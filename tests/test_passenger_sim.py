"""Tests for Vijayawada GTFS loader and anonymous live passenger simulator."""

from __future__ import annotations

from fleet_engine.gtfs_loader import classify_stop_weight, get_gtfs_summary, list_gtfs_routes
from fleet_engine.passenger_sim import (
    MAX_STANDING_FACTOR,
    crowding_band,
    simulate_live_fleet_passengers,
    simulate_route_trip,
    time_of_day_multiplier,
)


def test_stop_weight_hubs_rank_higher_than_local_stops():
    w_hub, cat_hub = classify_stop_weight("PNBS Bus Station")
    w_local, cat_local = classify_stop_weight("Small Colony Lane 3")
    assert w_hub > w_local
    assert cat_hub == "major_hub"
    assert cat_local == "local_stop"


def test_time_of_day_peaks_higher_than_night():
    am_mult, am_label = time_of_day_multiplier(8, weekend=False)
    pm_mult, pm_label = time_of_day_multiplier(18, weekend=False)
    night_mult, _ = time_of_day_multiplier(22, weekend=False)
    assert am_label == "AM peak"
    assert pm_label == "PM peak"
    assert am_mult > night_mult
    assert pm_mult > night_mult


def test_crowding_bands():
    assert crowding_band(30) == "Seats available"
    assert crowding_band(75) == "Busy"
    assert crowding_band(100) == "Full"
    assert crowding_band(115) == "Overcrowded"


def test_simulate_route_trip_respects_physical_bounds_and_privacy():
    res = simulate_route_trip(route_id="5G", seats=52, hour=8, minute=30, weekend=False)
    assert res["route_id"] == "5G"
    assert len(res["stops"]) > 0
    max_cap = int(round(52 * MAX_STANDING_FACTOR))
    for s in res["stops"]:
        assert s["boarded"] >= 0
        assert s["alighted"] >= 0
        assert 0 <= s["occupancy"] <= max_cap
        # Strictly anonymous counts: no PII keys
        for forbidden in ("name", "passenger_name", "phone", "mobile", "ticket_id"):
            assert forbidden not in s


def test_live_fleet_passengers_and_gtfs_summary():
    summary = get_gtfs_summary()
    assert summary["routes_count"] >= 4
    routes = list_gtfs_routes(limit=20)
    assert routes["total"] >= 4

    live = simulate_live_fleet_passengers(hour=8, minute=15, weekend=False)
    assert len(live["buses"]) == 60
    assert len(live["route_summary"]) >= 4
