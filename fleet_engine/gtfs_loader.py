"""Vijayawada GTFS feed loader (pre-indexed & cached) + APCRDA/CMP/JICA demand weights.

Loads real routes, stops, shapes, and timetables from:
    data/gtfs/vijayawada/  (reclaimchennai/India_GTFS vijayawada.zip)

Pre-indexes stops, stop_times, and shapes once in memory so passenger simulation
and route-detail lookups complete in milliseconds instead of rescanning 97k rows.
Falls back cleanly to data/osm_plan.json if the GTFS directory is missing.
"""

from __future__ import annotations

import json
import math
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

import pandas as pd

from fleet_engine.config import DATA_DIR, OSM_PLAN_PATH

GTFS_DIR: Path = DATA_DIR / "gtfs" / "vijayawada"
GTFS_ZIP_PATH: Path = DATA_DIR / "gtfs" / "vijayawada.zip"

# Aggregate trip-purpose shares grounded in Vijayawada CMP / outer-cordon OD studies
# (used strictly as relative demand-shape weights, NOT exact APSRTC ticket counts).
CMP_TRIP_PURPOSE_SHARES: dict[str, float] = {
    "work": 0.275,
    "business": 0.23,
    "education": 0.05,
    "shopping": 0.03,
    "social": 0.02,
    "other": 0.395,
}

# Relative stop-importance multipliers based on major Vijayawada/APCRDA hubs
_HUB_PATTERNS: list[tuple[re.Pattern[str], float, str]] = [
    (re.compile(r"\b(pnbs|pandit nehru|bus station|bus stand|central)\b", re.I), 3.0, "major_hub"),
    (re.compile(r"\b(benz circle|kaleswara|kr market|auto ?nagar|guntur|railway)\b", re.I), 2.4, "major_hub"),
    (
        re.compile(
            r"\b(mangalagiri|tadepalli|gannavaram|amaravati|kankipadu|ibrahimpatnam|gollapudi|vuyyuru|hanuman junction)\b",
            re.I,
        ),
        1.9,
        "corridor_node",
    ),
    (
        re.compile(r"\b(hospital|medical|college|university|school|institute|market|junction|cross|temple)\b", re.I),
        1.5,
        "activity_node",
    ),
]


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(a)))


def polyline_length_km(pts: list[list[float]]) -> float:
    if len(pts) < 2:
        return 0.0
    total = 0.0
    for i in range(1, len(pts)):
        total += _haversine_km(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1])
    return round(total, 2)


def _downsample_points(pts: list[list[float]], max_pts: int = 240) -> list[list[float]]:
    if len(pts) <= max_pts:
        return pts
    step = (len(pts) - 1) / (max_pts - 1)
    sampled = [pts[int(round(i * step))] for i in range(max_pts)]
    sampled[-1] = pts[-1]
    return sampled


def classify_stop_weight(stop_name: str) -> tuple[float, str]:
    """Return (relative_demand_weight, stop_category) for a stop name."""
    name = str(stop_name or "")
    for pat, weight, category in _HUB_PATTERNS:
        if pat.search(name):
            return weight, category
    return 0.7, "local_stop"


def has_gtfs_files(gtfs_dir: Path = GTFS_DIR) -> bool:
    """Return True if core GTFS CSV/TXT files exist."""
    return all((gtfs_dir / name).exists() for name in ("routes.txt", "stops.txt", "trips.txt"))


@lru_cache(maxsize=1)
def load_gtfs_bundle(gtfs_dir: Path = GTFS_DIR) -> dict[str, Any]:
    """Load and pre-index Vijayawada GTFS tables (or OSM fallback) once into memory."""
    if has_gtfs_files(gtfs_dir):
        routes_df = pd.read_csv(gtfs_dir / "routes.txt", dtype=str).fillna("")
        stops_df = pd.read_csv(gtfs_dir / "stops.txt", dtype=str).fillna("")
        trips_df = pd.read_csv(gtfs_dir / "trips.txt", dtype=str).fillna("")
        stop_times_path = gtfs_dir / "stop_times.txt"
        stop_times_df = (
            pd.read_csv(stop_times_path, dtype=str).fillna("")
            if stop_times_path.exists()
            else pd.DataFrame()
        )
        shapes_path = gtfs_dir / "shapes.txt"

        # Fast dict index of stops
        stops_by_id: dict[str, dict[str, Any]] = {}
        for r in stops_df.itertuples(index=False):
            sid = str(getattr(r, "stop_id", ""))
            sname = str(getattr(r, "stop_name", sid))
            try:
                lat = float(getattr(r, "stop_lat", ""))
                lon = float(getattr(r, "stop_lon", ""))
            except ValueError:
                lat, lon = None, None
            w, cat = classify_stop_weight(sname)
            stops_by_id[sid] = {
                "stop_id": sid,
                "stop_name": sname,
                "lat": lat,
                "lon": lon,
                "demand_weight": w,
                "stop_category": cat,
            }

        # Fast mapping: route_id -> list of trip_ids & representative shape_id
        trip_counts: dict[str, int] = {}
        first_trip_by_route: dict[str, str] = {}
        shape_by_route: dict[str, str] = {}
        trips_by_route: dict[str, list[str]] = {}
        for r in trips_df.itertuples(index=False):
            rid = str(getattr(r, "route_id", ""))
            tid = str(getattr(r, "trip_id", ""))
            shid = str(getattr(r, "shape_id", ""))
            trip_counts[rid] = trip_counts.get(rid, 0) + 1
            trips_by_route.setdefault(rid, []).append(tid)
            if rid not in first_trip_by_route:
                first_trip_by_route[rid] = tid
            if shid and rid not in shape_by_route:
                shape_by_route[rid] = shid

        # Index only the representative trip + departure times for each route
        needed_trips = set(first_trip_by_route.values())
        rep_stop_times: dict[str, list[tuple[int, str, str]]] = {}
        departures_by_trip: dict[str, str] = {}
        if not stop_times_df.empty:
            seq_col = pd.to_numeric(stop_times_df.get("stop_sequence", 0), errors="coerce").fillna(0).astype(int)
            # First departure per trip (stop_sequence == 1 or min)
            first_seq_df = stop_times_df.loc[seq_col <= 1, ["trip_id", "departure_time"]]
            for r in first_seq_df.itertuples(index=False):
                tid = str(r.trip_id)
                if tid not in departures_by_trip and r.departure_time:
                    departures_by_trip[tid] = str(r.departure_time)[:5]

            rep_df = stop_times_df.loc[stop_times_df["trip_id"].isin(needed_trips)].copy()
            rep_df["seq_num"] = pd.to_numeric(rep_df.get("stop_sequence", 0), errors="coerce").fillna(0).astype(int)
            rep_df = rep_df.sort_values(["trip_id", "seq_num"])
            for r in rep_df.itertuples(index=False):
                tid = str(r.trip_id)
                rep_stop_times.setdefault(tid, []).append(
                    (int(r.seq_num), str(r.stop_id), str(getattr(r, "departure_time", ""))[:5])
                )

        # Index shapes.txt once into dict[shape_id] -> [[lat, lon], ...]
        shapes_by_id: dict[str, list[list[float]]] = {}
        shapes_rows = 0
        if shapes_path.exists():
            sh_df = pd.read_csv(shapes_path)
            shapes_rows = int(len(sh_df))
            if {"shape_id", "shape_pt_lat", "shape_pt_lon", "shape_pt_sequence"}.issubset(sh_df.columns):
                sh_df["shape_id"] = sh_df["shape_id"].astype(str)
                sh_df = sh_df.sort_values(["shape_id", "shape_pt_sequence"])
                for shid, grp in sh_df.groupby("shape_id", sort=False):
                    pts = grp[["shape_pt_lat", "shape_pt_lon"]].values.tolist()
                    shapes_by_id[str(shid)] = [[round(float(a), 5), round(float(b), 5)] for a, b in pts]

        # Precompute route lookup dicts
        routes_meta: dict[str, dict[str, Any]] = {}
        short_to_ids: dict[str, list[str]] = {}
        for r in routes_df.itertuples(index=False):
            rid = str(getattr(r, "route_id", ""))
            short_name = str(getattr(r, "route_short_name", "") or rid)
            long_name = str(getattr(r, "route_long_name", "") or short_name)
            shid = shape_by_route.get(rid, "")
            sh_pts = shapes_by_id.get(shid, [])
            first_tid = first_trip_by_route.get(rid, "")
            st_list = rep_stop_times.get(first_tid, [])
            length_km = polyline_length_km(sh_pts)
            if length_km <= 0.0 and len(st_list) >= 2:
                s_pts = [
                    [stops_by_id[sid]["lat"], stops_by_id[sid]["lon"]]
                    for _, sid, _ in st_list
                    if sid in stops_by_id and stops_by_id[sid]["lat"] is not None
                ]
                length_km = polyline_length_km(s_pts)
            deps = sorted(
                {
                    departures_by_trip[tid]
                    for tid in trips_by_route.get(rid, [])
                    if tid in departures_by_trip
                }
            )
            routes_meta[rid] = {
                "route_id": rid,
                "route_short_name": short_name,
                "route_long_name": long_name,
                "trips_count": int(trip_counts.get(rid, 0)),
                "stops_count": int(len(st_list)),
                "length_km": round(length_km, 2),
                "shape_id": shid,
                "first_trip_id": first_tid,
                "departures": deps,
            }
            short_to_ids.setdefault(short_name.lower(), []).append(rid)

        return {
            "source": "gtfs_vijayawada",
            "source_label": "Vijayawada City GTFS (reclaimchennai/India_GTFS)",
            "routes_df": routes_df,
            "stops_df": stops_df,
            "trips_df": trips_df,
            "stop_times_count": int(len(stop_times_df)),
            "shapes_rows": shapes_rows,
            "stops_by_id": stops_by_id,
            "rep_stop_times": rep_stop_times,
            "shapes_by_id": shapes_by_id,
            "routes_meta": routes_meta,
            "short_to_ids": short_to_ids,
        }

    # Fallback: build minimal bundle from data/osm_plan.json
    osm_meta: dict[str, dict[str, Any]] = {}
    osm_short: dict[str, list[str]] = {}
    osm_stops_by_id: dict[str, dict[str, Any]] = {}
    osm_rep_st: dict[str, list[tuple[int, str, str]]] = {}
    osm_shapes: dict[str, list[list[float]]] = {}
    routes_rows, stops_rows, trips_rows = [], [], []
    if OSM_PLAN_PATH.exists():
        plan = json.loads(OSM_PLAN_PATH.read_text(encoding="utf-8"))
        for r in plan.get("routes", []):
            rid = str(r["route_id"])
            name = str(r.get("route_name", rid))
            lines = r.get("lines", [])
            flat = [pt for seg in lines for pt in seg]
            osm_shapes[rid] = flat
            st_entries = []
            for idx, (sname, lat, lon) in enumerate(r.get("stops", [])):
                sid = f"{rid}-S{idx + 1:02d}"
                w, cat = classify_stop_weight(str(sname))
                osm_stops_by_id[sid] = {
                    "stop_id": sid,
                    "stop_name": str(sname),
                    "lat": float(lat),
                    "lon": float(lon),
                    "demand_weight": w,
                    "stop_category": cat,
                }
                stops_rows.append(osm_stops_by_id[sid])
                st_entries.append((idx + 1, sid, ""))
            osm_rep_st[f"{rid}-T1"] = st_entries
            osm_meta[rid] = {
                "route_id": rid,
                "route_short_name": rid,
                "route_long_name": name,
                "trips_count": 1,
                "stops_count": len(st_entries),
                "length_km": float(r.get("length_km", 0.0)),
                "shape_id": rid,
                "first_trip_id": f"{rid}-T1",
                "departures": [],
            }
            osm_short[rid.lower()] = [rid]
            routes_rows.append({"route_id": rid, "route_short_name": rid, "route_long_name": name})
            trips_rows.append({"route_id": rid, "trip_id": f"{rid}-T1"})

    return {
        "source": "osm_fallback" if osm_meta else "empty",
        "source_label": "OpenStreetMap (data/osm_plan.json)" if osm_meta else "No transit feed available",
        "routes_df": pd.DataFrame(routes_rows),
        "stops_df": pd.DataFrame(stops_rows),
        "trips_df": pd.DataFrame(trips_rows),
        "stop_times_count": 0,
        "shapes_rows": sum(len(v) for v in osm_shapes.values()),
        "stops_by_id": osm_stops_by_id,
        "rep_stop_times": osm_rep_st,
        "shapes_by_id": osm_shapes,
        "routes_meta": osm_meta,
        "short_to_ids": osm_short,
    }


def resolve_gtfs_route_id(route_id: str, gtfs_dir: Path = GTFS_DIR) -> str | None:
    """Resolve either a full GTFS route_id or a short name (e.g. '301', '5G')."""
    bundle = load_gtfs_bundle(gtfs_dir)
    meta = bundle["routes_meta"]
    if route_id in meta:
        return route_id
    matches = bundle["short_to_ids"].get(route_id.strip().lower(), [])
    if matches:
        # Pick the variant with the most stops / trips
        matches_sorted = sorted(
            matches,
            key=lambda x: (meta[x]["stops_count"], meta[x]["trips_count"]),
            reverse=True,
        )
        return matches_sorted[0]
    return None


@lru_cache(maxsize=512)
def get_stops_for_route(route_id: str, gtfs_dir: Path = GTFS_DIR) -> list[dict[str, Any]]:
    """Return cached ordered stop list (with demand weights) for a route."""
    bundle = load_gtfs_bundle(gtfs_dir)
    resolved = resolve_gtfs_route_id(route_id, gtfs_dir)
    if resolved:
        info = bundle["routes_meta"][resolved]
        st_entries = bundle["rep_stop_times"].get(info["first_trip_id"], [])
        stops_by_id = bundle["stops_by_id"]
        out: list[dict[str, Any]] = []
        for _, sid, dep_t in st_entries:
            s = stops_by_id.get(sid)
            if not s:
                continue
            out.append({**s, "scheduled_time": dep_t})
        if out:
            return out

    # Fallback to OSM plan exact route_id
    if OSM_PLAN_PATH.exists():
        plan = json.loads(OSM_PLAN_PATH.read_text(encoding="utf-8"))
        for r in plan.get("routes", []):
            if str(r["route_id"]).lower() == route_id.lower():
                out = []
                for idx, (sname, lat, lon) in enumerate(r.get("stops", [])):
                    w, cat = classify_stop_weight(str(sname))
                    out.append(
                        {
                            "stop_id": f"{route_id}-S{idx + 1:02d}",
                            "stop_name": str(sname),
                            "lat": float(lat),
                            "lon": float(lon),
                            "demand_weight": w,
                            "stop_category": cat,
                            "scheduled_time": "",
                        }
                    )
                return out
    return []


def get_gtfs_summary(gtfs_dir: Path = GTFS_DIR) -> dict[str, Any]:
    """Return high-level counts and demand-weight source notes."""
    bundle = load_gtfs_bundle(gtfs_dir)
    return {
        "source": bundle["source"],
        "source_label": bundle["source_label"],
        "routes_count": int(len(bundle["routes_df"])),
        "stops_count": int(len(bundle["stops_df"])),
        "trips_count": int(len(bundle["trips_df"])),
        "stop_times_count": int(bundle["stop_times_count"]),
        "shapes_points": int(bundle["shapes_rows"]),
        "demand_weight_source": (
            "APCRDA CTTS / Vijayawada Comprehensive Mobility Plan (CMP) / JICA aggregate "
            "trip-purpose and corridor-hub shares (relative weights only — NOT exact APSRTC ticket counts)."
        ),
        "trip_purpose_shares": CMP_TRIP_PURPOSE_SHARES,
    }


def list_gtfs_routes(
    search: str = "",
    limit: int = 400,
    gtfs_dir: Path = GTFS_DIR,
) -> dict[str, Any]:
    """Return searchable list of all Vijayawada GTFS routes sorted by trips & allocations."""
    bundle = load_gtfs_bundle(gtfs_dir)
    meta = bundle["routes_meta"]
    if not meta:
        return {"source": bundle["source"], "total": 0, "items": []}

    q = search.strip().lower()
    items: list[dict[str, Any]] = []
    for rid, info in meta.items():
        short_name = info["route_short_name"]
        long_name = info["route_long_name"]
        if q and q not in rid.lower() and q not in short_name.lower() and q not in long_name.lower():
            continue
        items.append(
            {
                "route_id": rid,
                "route_short_name": short_name,
                "route_long_name": long_name,
                "trips_count": info["trips_count"],
                "stops_count": info["stops_count"],
                "length_km": info["length_km"],
            }
        )
    # Sort featured routes with more trips / stops first
    items.sort(key=lambda x: (x["trips_count"], x["stops_count"]), reverse=True)
    total = len(items)
    return {
        "source": bundle["source"],
        "total": total,
        "items": items[: max(1, min(limit, 500))],
    }


def get_route_detail(route_id: str, gtfs_dir: Path = GTFS_DIR) -> dict[str, Any] | None:
    """Return full route geometry (shapes.txt), ordered stops, departures, and length."""
    bundle = load_gtfs_bundle(gtfs_dir)
    resolved = resolve_gtfs_route_id(route_id, gtfs_dir)
    if not resolved:
        return None
    info = bundle["routes_meta"][resolved]
    stops = get_stops_for_route(resolved, gtfs_dir)
    raw_shape = bundle["shapes_by_id"].get(info["shape_id"], [])
    if not raw_shape and stops:
        raw_shape = [[s["lat"], s["lon"]] for s in stops if s["lat"] is not None and s["lon"] is not None]
    shape_points = _downsample_points(raw_shape, max_pts=240)
    length_km = info["length_km"] or polyline_length_km(raw_shape)
    return {
        "route_id": resolved,
        "route_short_name": info["route_short_name"],
        "route_long_name": info["route_long_name"],
        "trips_count": info["trips_count"],
        "stops_count": len(stops),
        "length_km": round(float(length_km), 2),
        "shape_points": shape_points,
        "stops": stops,
        "departures": info["departures"][:40],
    }
