"""Tests for unified GTFS<->Fleet sync (BUS-032 on Amaravati 301) & ML traffic model."""

from __future__ import annotations

import time

from fastapi.testclient import TestClient

from backend.main import app
from fleet_engine.gtfs_loader import get_route_detail
from fleet_engine.gtfs_sync import build_gtfs_allocation, get_bus_allocation, get_buses_for_gtfs_route
from fleet_engine.passenger_sim import simulate_live_fleet_passengers
from fleet_engine.traffic_model import predict_hourly_curve, predict_trip_duration


def test_bus_032_is_assigned_to_amaravati_301():
    alloc = get_bus_allocation("BUS-032")
    assert alloc is not None
    assert alloc["gtfs_short_name"] == "301"
    assert "amaravati" in alloc["gtfs_long_name"].lower()
    assert alloc["all_stops_count"] >= 5
    assert alloc["bus_daily_trips"] >= 1

    buses = get_buses_for_gtfs_route("301")
    assert any(b["bus_id"] == "BUS-032" for b in buses)


def test_all_60_buses_allocated_to_real_gtfs_routes():
    df = build_gtfs_allocation()
    assert len(df) == 60
    assert (df["stops_count"] > 0).all()
    assert (df["length_km"] > 0).all()


def test_afternoon_3pm_trip_faster_than_evening_rush():
    t_3pm = predict_trip_duration(length_km=42.0, stop_count=20, hour=15, weekend=False)
    t_6pm = predict_trip_duration(length_km=42.0, stop_count=20, hour=18, weekend=False)
    assert t_3pm["predicted_duration_min"] < t_6pm["predicted_duration_min"]
    assert t_6pm["traffic_delay_min"] > t_3pm["traffic_delay_min"]
    assert t_6pm["traffic_level"] == "Heavy traffic"

    curve = predict_hourly_curve(length_km=42.0, stop_count=20, weekend=False)
    assert len(curve) == 19  # 05:00..23:00


def test_gtfs_route_detail_has_real_shape_and_fast_live_sim():
    detail = get_route_detail("301")
    assert detail is not None
    assert len(detail["shape_points"]) >= 10
    assert len(detail["stops"]) >= 5

    # Warm cache then verify live simulation completes very quickly
    simulate_live_fleet_passengers(hour=15, minute=0, weekend=False)
    t0 = time.perf_counter()
    res = simulate_live_fleet_passengers(hour=18, minute=0, weekend=False)
    elapsed_ms = (time.perf_counter() - t0) * 1000
    assert len(res["buses"]) == 60
    assert elapsed_ms < 1000, f"Expected cached live sim <1s, took {elapsed_ms:.1f}ms"


def test_synced_api_endpoints():
    client = TestClient(app)

    r_detail = client.get("/api/gtfs/routes/301/detail?hour=18&weekend=false")
    assert r_detail.status_code == 200
    d = r_detail.json()
    assert any(b["bus_id"] == "BUS-032" for b in d["assigned_buses"])
    assert len(d["shape_points"]) >= 10

    r_bus = client.get("/api/buses/BUS-032/synced?hour=15&weekend=false")
    assert r_bus.status_code == 200
    b = r_bus.json()
    assert b["gtfs_short_name"] == "301"
    assert "amaravati" in b["gtfs_long_name"].lower()
    assert b["compare_3pm"]["predicted_duration_min"] < b["compare_6pm"]["predicted_duration_min"]

    r_tr = client.get("/api/traffic/predict?route_id=301&hour=18&weekend=false")
    assert r_tr.status_code == 200
    assert r_tr.json()["afternoon_3pm"]["predicted_duration_min"] < r_tr.json()["evening_6pm"]["predicted_duration_min"]
