"""Unified Bus <-> Vijayawada GTFS route allocation table (Routes <-> Fleet Health sync).

Explicitly allocates BUS-032 to route 301 ('Amaravati to Vijayawada Bus Station')
and distributes all 60 buses across real Vijayawada GTFS routes with staggered
departures so both modules stay 100% in sync.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

import pandas as pd

from fleet_engine.config import BUS_MASTER_PATH, DATA_DIR
from fleet_engine.gtfs_loader import (
    get_route_detail,
    list_gtfs_routes,
    load_gtfs_bundle,
    resolve_gtfs_route_id,
)

GTFS_ALLOC_PATH: Path = DATA_DIR / "fleet" / "gtfs_allocation.csv"

# Explicit showcase / pinned bus-to-GTFS-route assignments
PINNED_BUS_ROUTES: dict[str, str] = {
    "BUS-032": "301",  # Amaravati to Vijayawada Bus Station (user-requested sync!)
}


@lru_cache(maxsize=1)
def build_gtfs_allocation() -> pd.DataFrame:
    """Build deterministic mapping for every bus (BUS-001..BUS-060) to a real GTFS route."""
    if not BUS_MASTER_PATH.exists():
        return pd.DataFrame()
    master = pd.read_csv(BUS_MASTER_PATH)
    bundle = load_gtfs_bundle()
    meta = bundle["routes_meta"]
    gtfs_list = list_gtfs_routes(limit=400)["items"]

    # Prefer core corridors + high-frequency GTFS routes (incl. 301 Amaravati)
    featured_shorts = ["5G", "16RR", "345", "GNT", "301", "241E", "3", "122", "239", "241H", "203C"]
    pool_ids: list[str] = []
    for sh in featured_shorts:
        rid = resolve_gtfs_route_id(sh)
        if rid and rid not in pool_ids:
            pool_ids.append(rid)
    for item in gtfs_list:
        if len(pool_ids) >= 20:
            break
        if item["route_id"] not in pool_ids and item["stops_count"] >= 6:
            pool_ids.append(item["route_id"])

    # Fallback if GTFS wasn't loaded
    if not pool_ids:
        pool_ids = list(meta.keys())

    route_slot: dict[str, int] = {}
    rows: list[dict[str, Any]] = []

    for idx, r in enumerate(master.sort_values("bus_id").itertuples(index=False)):
        bid = str(r.bus_id)
        osm_route = str(r.assigned_route_id)

        gtfs_rid: str | None = None
        if bid in PINNED_BUS_ROUTES:
            gtfs_rid = resolve_gtfs_route_id(PINNED_BUS_ROUTES[bid])
        if not gtfs_rid:
            # Match core OSM route when available, else cycle real GTFS pool
            candidate = resolve_gtfs_route_id(osm_route)
            if candidate and idx % 2 == 0:
                gtfs_rid = candidate
            elif pool_ids:
                gtfs_rid = pool_ids[idx % len(pool_ids)]
            else:
                gtfs_rid = osm_route

        info = meta.get(gtfs_rid, {})
        short_name = str(info.get("route_short_name", osm_route))
        long_name = str(info.get("route_long_name", osm_route))
        stops_count = int(info.get("stops_count", 0))
        route_trips = int(info.get("trips_count", 0))
        length_km = float(info.get("length_km", getattr(r, "assigned_route_length_km", 10.0)))
        if length_km <= 0:
            length_km = float(getattr(r, "assigned_route_length_km", 10.0))

        slot = route_slot.get(gtfs_rid, 0)
        route_slot[gtfs_rid] = slot + 1
        dep_list = info.get("departures", [])
        if dep_list:
            first_dep = dep_list[slot % len(dep_list)]
        else:
            total_min = 5 * 60 + slot * 15
            first_dep = f"{(total_min // 60) % 24:02d}:{total_min % 60:02d}"

        # Realistic daily trips per bus based on route length
        if length_km >= 35:
            daily_trips_bus = 4
        elif length_km >= 18:
            daily_trips_bus = 6
        else:
            daily_trips_bus = 10

        rows.append(
            {
                "bus_id": bid,
                "osm_route_id": osm_route,
                "gtfs_route_id": gtfs_rid,
                "gtfs_short_name": short_name,
                "gtfs_long_name": long_name,
                "stops_count": stops_count,
                "length_km": round(length_km, 2),
                "route_total_trips": route_trips,
                "bus_daily_trips": daily_trips_bus,
                "first_departure_time": first_dep,
                "seats": int(r.seats),
                "depot": str(r.depot),
            }
        )

    df = pd.DataFrame(rows)
    GTFS_ALLOC_PATH.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(GTFS_ALLOC_PATH, index=False)
    return df


def get_buses_for_gtfs_route(route_id: str) -> list[dict[str, Any]]:
    """Return all Fleet Health buses assigned to a given GTFS route_id or short_name."""
    df = build_gtfs_allocation()
    if df.empty:
        return []
    resolved = resolve_gtfs_route_id(route_id) or route_id
    sub = df.loc[
        (df["gtfs_route_id"] == resolved)
        | (df["gtfs_short_name"].str.lower() == route_id.strip().lower())
    ]
    return sub.to_dict("records")


def get_bus_allocation(bus_id: str) -> dict[str, Any] | None:
    """Return the unified GTFS allocation + stops preview for a single bus."""
    df = build_gtfs_allocation()
    if df.empty:
        return None
    sub = df.loc[df["bus_id"] == bus_id]
    if sub.empty:
        return None
    row = sub.iloc[0].to_dict()
    detail = get_route_detail(str(row["gtfs_route_id"]))
    row["stops_preview"] = detail["stops"][:12] if detail else []
    row["all_stops_count"] = detail["stops_count"] if detail else int(row["stops_count"])
    return row
