"""Anonymous real-time passenger counter simulator (APC / ETM style).

Models per-stop boardings, alightings, live occupancy, and crowding bands
strictly as ANONYMOUS counts (no personal names, phone numbers, or rider IDs).
Weights are grounded in Vijayawada CMP / APCRDA / JICA time-of-day peaks and
hub importance, NOT claimed as real APSRTC ticket counts.
"""

from __future__ import annotations

import hashlib
from datetime import datetime
from typing import Any

import numpy as np
import pandas as pd

from fleet_engine.config import BUS_MASTER_PATH
from fleet_engine.gtfs_loader import get_stops_for_route
from fleet_engine.gtfs_sync import build_gtfs_allocation

MAX_STANDING_FACTOR = 1.25


def time_of_day_multiplier(hour: int, weekend: bool = False) -> tuple[float, str]:
    """Return (demand_multiplier, period_label) based on Vijayawada urban peaks."""
    h = int(hour) % 24
    if 5 <= h < 7:
        return (0.35 if weekend else 0.45), "Early morning"
    if 7 <= h < 11:
        return (0.85 if weekend else 1.65), "AM peak"
    if 11 <= h < 16:
        return (0.80 if weekend else 0.75), "Midday"
    if 16 <= h < 21:
        return (1.45 if weekend else 1.70), "PM peak"
    if 21 <= h < 23:
        return 0.35, "Late evening"
    return 0.15, "Off-hours"


def crowding_band(load_pct: float) -> str:
    """Classify occupancy percentage into plain-English crowding status."""
    if load_pct < 60.0:
        return "Seats available"
    if load_pct < 90.0:
        return "Busy"
    if load_pct <= 105.0:
        return "Full"
    return "Overcrowded"


def _seed_from_key(key: str) -> int:
    digest = hashlib.sha256(key.encode("utf-8")).digest()
    return int.from_bytes(digest[:4], byteorder="little", signed=False)


def simulate_route_trip(
    route_id: str,
    seats: int = 52,
    hour: int = 8,
    minute: int = 30,
    weekend: bool = False,
    bus_id: str = "SIM",
) -> dict[str, Any]:
    """Simulate anonymous stop-by-stop boardings, alightings, and occupancy for a route."""
    stops = get_stops_for_route(route_id)
    if not stops:
        return {
            "route_id": route_id,
            "bus_id": bus_id,
            "hour": hour,
            "minute": minute,
            "weekend": weekend,
            "period": time_of_day_multiplier(hour, weekend)[1],
            "seats": int(seats),
            "peak_occupancy": 0,
            "peak_load_pct": 0.0,
            "crowding": "Seats available",
            "total_boardings": 0,
            "stops": [],
            "data_note": "Simulated anonymous passenger counts (APC/ETM style). No personal data.",
        }

    tod_mult, period = time_of_day_multiplier(hour, weekend)
    # Deterministic within a 1-minute bucket so repeated refreshes feel live & consistent
    rng = np.random.default_rng(_seed_from_key(f"{bus_id}:{route_id}:{hour}:{minute}:{int(weekend)}"))
    max_cap = int(round(seats * MAX_STANDING_FACTOR))
    n = len(stops)

    occupancy = 0
    total_boarded = 0
    peak_occ = 0
    stop_events: list[dict[str, Any]] = []

    for idx, s in enumerate(stops):
        progress = idx / max(1, n - 1)
        weight = float(s["demand_weight"])

        # Boarding ramps down toward end of route; alighting ramps up
        board_curve = max(0.0, 1.0 - 0.85 * progress)
        alight_curve = 0.0 if idx == 0 else (1.0 if idx == n - 1 else 0.12 + 0.55 * progress)

        expected_board = 6.5 * weight * tod_mult * board_curve
        boarded = int(rng.poisson(max(0.0, expected_board))) if idx < n - 1 else 0

        if idx == n - 1:
            alighted = occupancy
        else:
            expected_alight = occupancy * min(0.85, alight_curve)
            alighted = int(min(occupancy, rng.poisson(max(0.0, expected_alight))))

        occupancy = occupancy - alighted
        room = max(0, max_cap - occupancy)
        boarded = min(boarded, room)
        occupancy += boarded

        total_boarded += boarded
        peak_occ = max(peak_occ, occupancy)
        load_pct = round((occupancy / max(1, seats)) * 100.0, 1)

        stop_events.append(
            {
                "stop_id": s["stop_id"],
                "stop_name": s["stop_name"],
                "stop_category": s["stop_category"],
                "demand_weight": weight,
                "boarded": boarded,
                "alighted": alighted,
                "occupancy": occupancy,
                "seats": int(seats),
                "load_pct": load_pct,
                "crowding": crowding_band(load_pct),
                "scheduled_time": s.get("scheduled_time", ""),
            }
        )

    peak_load = round((peak_occ / max(1, seats)) * 100.0, 1)
    return {
        "route_id": route_id,
        "bus_id": bus_id,
        "hour": int(hour),
        "minute": int(minute),
        "weekend": bool(weekend),
        "period": period,
        "seats": int(seats),
        "peak_occupancy": peak_occ,
        "peak_load_pct": peak_load,
        "crowding": crowding_band(peak_load),
        "total_boardings": total_boarded,
        "stops": stop_events,
        "data_note": "Simulated anonymous passenger counts (APC/ETM style). No personal data.",
    }


def simulate_live_fleet_passengers(
    hour: int | None = None,
    minute: int | None = None,
    weekend: bool | None = None,
) -> dict[str, Any]:
    """Return live simulated anonymous occupancy for every bus in bus_master.csv."""
    now = datetime.now()
    h = now.hour if hour is None else int(hour) % 24
    m = now.minute if minute is None else int(minute) % 60
    wk = (now.weekday() >= 5) if weekend is None else bool(weekend)
    _, period = time_of_day_multiplier(h, wk)

    alloc = build_gtfs_allocation()
    if not alloc.empty:
        source_df = alloc
        use_gtfs = True
    elif BUS_MASTER_PATH.exists():
        source_df = pd.read_csv(BUS_MASTER_PATH)
        use_gtfs = False
    else:
        return {
            "timestamp": now.isoformat(timespec="seconds"),
            "hour": h,
            "minute": m,
            "weekend": wk,
            "period": period,
            "buses": [],
            "route_summary": [],
            "overcrowded_routes": [],
        }

    buses: list[dict[str, Any]] = []
    for idx, r in enumerate(source_df.itertuples(index=False)):
        bid = str(r.bus_id)
        rid = str(r.gtfs_short_name if use_gtfs else r.assigned_route_id)
        gtfs_rid = str(r.gtfs_route_id if use_gtfs else r.assigned_route_id)
        seats = int(r.seats)
        trip = simulate_route_trip(
            route_id=gtfs_rid,
            seats=seats,
            hour=h,
            minute=m,
            weekend=wk,
            bus_id=bid,
        )
        if trip["stops"]:
            # Spread buses evenly along the route stops
            stop_idx = (idx + m) % max(1, len(trip["stops"]) - 1)
            cur = trip["stops"][stop_idx]
        else:
            cur = {
                "stop_name": "In transit",
                "boarded": 0,
                "alighted": 0,
                "occupancy": 0,
                "load_pct": 0.0,
                "crowding": "Seats available",
            }
        buses.append(
            {
                "bus_id": bid,
                "route_id": rid,
                "current_stop": cur["stop_name"],
                "boarded": int(cur["boarded"]),
                "alighted": int(cur["alighted"]),
                "occupancy": int(cur["occupancy"]),
                "seats": seats,
                "load_pct": float(cur["load_pct"]),
                "crowding": str(cur["crowding"]),
            }
        )

    bdf = pd.DataFrame(buses)
    route_summary: list[dict[str, Any]] = []
    overcrowded_routes: list[str] = []
    if not bdf.empty:
        for rid, grp in bdf.groupby("route_id"):
            avg_load = round(float(grp["load_pct"].mean()), 1)
            band = crowding_band(avg_load)
            n_over = int((grp["crowding"] == "Overcrowded").sum())
            if band in ("Full", "Overcrowded") or n_over >= 2:
                overcrowded_routes.append(str(rid))
            route_summary.append(
                {
                    "route_id": str(rid),
                    "active_buses": int(len(grp)),
                    "avg_occupancy": round(float(grp["occupancy"].mean()), 1),
                    "avg_load_pct": avg_load,
                    "crowding": band,
                    "overcrowded_buses": n_over,
                }
            )

    return {
        "timestamp": now.isoformat(timespec="seconds"),
        "hour": h,
        "minute": m,
        "weekend": wk,
        "period": period,
        "buses": buses,
        "route_summary": route_summary,
        "overcrowded_routes": overcrowded_routes,
    }
