"""FastAPI backend for Bus Co-Pilot — Fleet Health module.

Run with:
    uvicorn backend.main:app --reload --port 8000
"""

from __future__ import annotations

import csv
import io
from contextlib import asynccontextmanager
from typing import AsyncIterator

import pandas as pd
from fastapi import APIRouter, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from fastapi.staticfiles import StaticFiles

import decisions
from backend.data import DataStore, load_data_store
from backend.db import (
    count_incidents_by_cause,
    get_incident,
    init_db,
    insert_feedback,
    insert_incident,
    insert_oil_change,
    list_feedback,
    list_incidents,
    list_oil_changes,
    update_incident_status,
)
from backend.positions import haversine_km
from backend.schemas import (
    BANNER_TEXT,
    BackupOption,
    BackupOptionsResponse,
    BusDetailResponse,
    BusDieselInfo,
    BusDutyInfo,
    BusOilResponse,
    BusOpsResponse,
    BusRiskPoint,
    BusSensorsResponse,
    BusTyreHistoryResponse,
    BusTyresResponse,
    ChecklistItem,
    DaysResponse,
    FeedbackCreate,
    FeedbackItem,
    FeedbackListResponse,
    FleetOpsSummaryResponse,
    FleetRiskItem,
    FleetRiskResponse,
    FleetSummaryResponse,
    GovernanceResponse,
    HealthResponse,
    IncidentCreate,
    IncidentItem,
    IncidentListResponse,
    IncidentStatusUpdate,
    JobCardResponse,
    OilChangeCreate,
    OilChangeItem,
    OpsFlagBus,
    OpsModelReportsResponse,
    OpsWhatIfRequest,
    OpsWhatIfResponse,
    ModelImportanceResponse,
    ModelPerformanceResponse,
    RiskBandCounts,
    SensorBaselinePoint,
    SensorSeries,
    TopMover,
    TyreEventRecord,
    TyreHistoryRecord,
    TyrePoint,
    TyrePositionSeries,
    WhatIfRequest,
    WhatIfResponse,
    WhatIfSnapshot,
    WhatIfTyreStatus,
)
from fleet_engine.config import (
    BACKUP_AVG_SPEED_KMPH,
    BACKUP_MAX_OPTIONS,
    EVENT_STUDY_SENSORS,
    FIGURES_DIR,
    TYRE_EVENTS_PATH,
    TYRE_HISTORY_PATH,
    TYRE_POSITIONS,
)
from fleet_engine.features import build_feature_table
from fleet_engine.score import score_dataframe
from fleet_engine.tyre_history import build_tyre_history
from fleet_engine.tyre_monitor import monitor_tyre_pressures

# Plausible physical ranges for POST /api/whatif validation (HTTP 400 on violation)
WHATIF_VALID_RANGES: dict[str, tuple[float, float]] = {
    "engine_hours": (0.0, 500000.0),
    "engine_rpm": (0.0, 6000.0),
    "coolant_temp_c": (20.0, 150.0),
    "oil_pressure_kpa": (0.0, 1000.0),
    "fuel_rate_lph": (0.0, 150.0),
    "engine_load_pct": (0.0, 100.0),
    "battery_voltage": (10.0, 36.0),
    "intake_air_temp_c": (-30.0, 100.0),
    "adblue_level_pct": (0.0, 100.0),
    "fault_codes": (0.0, 100.0),
    **{pos: (0.0, 1200.0) for pos in TYRE_POSITIONS},
}

_STORE: DataStore | None = None

ILLUSTRATIVE_CHECKLIST_BASE: list[tuple[str, str]] = [
    ("Coolant", "Inspect coolant level, radiator fins, hoses, clamps, and thermostat operation."),
    ("Oil Pressure", "Check engine oil level/viscosity, filter housing, oil pump, and pressure sender."),
    ("Battery / Alternator", "Load-test battery bank, inspect terminals/cables, and verify alternator charging voltage."),
    ("Fuel System", "Check fuel rail/injector lines for leaks, filter clogging, and abnormal consumption."),
    ("Air Intake", "Inspect air filter element, intake ducting clamps, turbo hoses, and charge-air cooler."),
]


def get_store() -> DataStore:
    """Return the loaded DataStore singleton."""
    global _STORE
    if _STORE is None:
        _STORE = load_data_store()
    return _STORE


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Load parquet, CSV, report metrics, metadata, governance, and SQLite once at startup."""
    global _STORE
    init_db()
    _STORE = load_data_store()
    yield


app = FastAPI(
    title="Bus Co-Pilot API",
    version="1.1.0",
    description="Bus Co-Pilot Fleet Health API. Synthetic data. Decision-support only.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

router = APIRouter()

FIGURES_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/static/figures", StaticFiles(directory=str(FIGURES_DIR)), name="figures")


def _resolve_day(store: DataStore, day: int | None) -> int:
    if not store.available_days:
        raise HTTPException(status_code=404, detail="No scored days available in risk table.")
    selected = store.available_days[-1] if day is None else int(day)
    if selected not in store.available_days:
        raise HTTPException(
            status_code=404,
            detail=(
                f"Day {selected} not found. Available days: "
                f"{store.available_days[0]}..{store.available_days[-1]}."
            ),
        )
    return selected


def _require_bus(store: DataStore, bus_id: str) -> None:
    if bus_id not in store.bus_ids:
        raise HTTPException(
            status_code=404,
            detail=f"Bus '{bus_id}' not found in scored fleet.",
        )


def _lookup_risk_score(store: DataStore, bus_id: str, day: int) -> float | None:
    match = store.risk_df.loc[
        (store.risk_df["bus_id"] == bus_id) & (store.risk_df["day"] == day),
        "risk_score",
    ]
    if match.empty:
        return None
    return float(match.iloc[0])


def _build_checklist(reasons: list[str]) -> list[ChecklistItem]:
    joined = " ".join(reasons).lower()
    items: list[ChecklistItem] = []
    keywords = {
        "Coolant": ("coolant", "temp"),
        "Oil Pressure": ("oil", "pressure"),
        "Battery / Alternator": ("battery", "voltage", "alternator"),
        "Fuel System": ("fuel",),
        "Air Intake": ("intake", "air"),
    }
    for subsystem, check in ILLUSTRATIVE_CHECKLIST_BASE:
        hits = any(kw in joined for kw in keywords[subsystem])
        items.append(
            ChecklistItem(
                subsystem=subsystem,
                check=check,
                priority="High" if hits else "Standard",
            )
        )
    return items


@router.get("/api/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    """Return service health, rows loaded, model metadata, and external/internal incident counts."""
    store = get_store()
    return HealthResponse(
        status="ok",
        banner=BANNER_TEXT,
        rows_loaded=int(len(store.risk_df)),
        model_version=str(store.metadata.get("model_version", "unknown")),
        trained_at_utc=str(store.metadata.get("trained_at_utc", "unknown")),
        incident_counts=count_incidents_by_cause(),
    )


@router.get("/api/governance", response_model=GovernanceResponse)
def get_governance() -> GovernanceResponse:
    """Return MeitY AI Governance mapping, synthetic-data disclosure, and limitations."""
    store = get_store()
    if not store.governance:
        raise HTTPException(status_code=404, detail="Governance document not found.")
    return GovernanceResponse(
        banner=BANNER_TEXT,
        title=store.governance["title"],
        framework=store.governance["framework"],
        synthetic_data_disclosure=store.governance["synthetic_data_disclosure"],
        personal_data_statement=store.governance["personal_data_statement"],
        principles_mapping=store.governance["principles_mapping"],
        known_limitations=store.governance["known_limitations"],
        metadata=store.metadata,
    )


@router.get("/api/days", response_model=DaysResponse)
def get_days() -> DaysResponse:
    """Return min/max day and list of all available scored days."""
    store = get_store()
    if not store.available_days:
        raise HTTPException(status_code=404, detail="No scored days available.")
    return DaysResponse(
        banner=BANNER_TEXT,
        min_day=store.available_days[0],
        max_day=store.available_days[-1],
        days=store.available_days,
    )


@router.get("/api/fleet/summary", response_model=FleetSummaryResponse)
def get_fleet_summary(day: int | None = Query(default=None)) -> FleetSummaryResponse:
    """Return counts per risk band, mean risk, and top mover vs previous day."""
    store = get_store()
    selected_day = _resolve_day(store, day)
    day_df = store.risk_df.loc[store.risk_df["day"] == selected_day]

    counts = day_df["risk_band"].value_counts().to_dict()
    band_counts = RiskBandCounts(
        High=int(counts.get("High", 0)),
        Medium=int(counts.get("Medium", 0)),
        Low=int(counts.get("Low", 0)),
    )

    top_mover: TopMover | None = None
    movers = day_df.dropna(subset=["delta"])
    if not movers.empty:
        best_idx = movers["delta"].abs().idxmax()
        row = movers.loc[best_idx]
        top_mover = TopMover(
            bus_id=str(row["bus_id"]),
            risk_score=float(row["risk_score"]),
            previous_risk_score=float(row["prev_risk_score"]),
            delta=float(row["delta"]),
        )

    return FleetSummaryResponse(
        banner=BANNER_TEXT,
        day=selected_day,
        total_buses=int(len(day_df)),
        band_counts=band_counts,
        mean_risk=round(float(day_df["risk_score"].mean()), 2),
        top_mover=top_mover,
    )


def _tyre_alert_for_bus(store: DataStore, bus_id: str, day: int) -> tuple[str, str]:
    """Return (none|watch|critical, message) combining daily status and tyre history flags."""
    critical_msgs: list[str] = []
    watch_msgs: list[str] = []

    # Check condition history strictly up to the selected day (no future leak)
    if not store.tyre_history_df.empty:
        h_sub = store.tyre_history_df.loc[
            (store.tyre_history_df["bus_id"] == bus_id)
            & (store.tyre_history_df["flag"] == "Inspect before reuse")
            & (
                store.tyre_history_df["last_event_day"].isna()
                | (store.tyre_history_df["last_event_day"] <= day)
            )
        ]
        for row in h_sub.itertuples(index=False):
            critical_msgs.append(f"Inspect before reuse: {row.message}")

    # Check daily tyre status alerts
    if not store.tyre_status_df.empty:
        s_sub = store.tyre_status_df.loc[
            (store.tyre_status_df["bus_id"] == bus_id)
            & (store.tyre_status_df["day"] == day)
        ]
        for row in s_sub.itertuples(index=False):
            st = str(row.status)
            if st in ("Critical", "Sudden loss", "Leak suspected"):
                critical_msgs.append(str(row.message))
            elif st == "Watch" or bool(row.dual_mismatch):
                watch_msgs.append(str(row.message))

    if critical_msgs:
        return "critical", critical_msgs[0]
    if watch_msgs:
        return "watch", watch_msgs[0]
    return "none", ""


@router.get("/api/fleet/risk", response_model=FleetRiskResponse)
def get_fleet_risk(
    day: int | None = Query(default=None),
    band: str | None = Query(default=None),
    search: str | None = Query(default=None),
    sort: str = Query(default="risk_score"),
    order: str = Query(default="desc"),
) -> FleetRiskResponse:
    """Return ranked fleet risk list; critical tyre alerts rank with high-risk buses."""
    store = get_store()
    selected_day = _resolve_day(store, day)
    filtered = store.risk_df.loc[store.risk_df["day"] == selected_day].copy()

    if band and band.strip().lower() not in ("", "all"):
        filtered = filtered.loc[
            filtered["risk_band"].str.lower() == band.strip().lower()
        ]
    if search and search.strip():
        filtered = filtered.loc[
            filtered["bus_id"].str.contains(search.strip(), case=False, na=False)
        ]

    # Attach tyre alerts
    alert_levels: list[str] = []
    alert_msgs: list[str] = []
    for bid in filtered["bus_id"].tolist():
        lvl, msg = _tyre_alert_for_bus(store, str(bid), selected_day)
        alert_levels.append(lvl)
        alert_msgs.append(msg)
    filtered["tyre_alert_level"] = alert_levels
    filtered["tyre_message"] = alert_msgs

    allowed_sort = {"bus_id", "risk_score", "risk_band", "delta"}
    sort_col = sort if sort in allowed_sort else "risk_score"
    ascending = order.lower() == "asc"

    if sort_col == "risk_score" and not ascending:
        # Critical tyre alerts (incl. "Inspect before reuse") rank with High-risk buses
        filtered["_is_priority"] = (
            (filtered["risk_band"] == "High") | (filtered["tyre_alert_level"] == "critical")
        ).astype(int)
        filtered = filtered.sort_values(
            by=["_is_priority", "risk_score"],
            ascending=[False, False],
            na_position="last",
        )
    else:
        filtered = filtered.sort_values(by=sort_col, ascending=ascending, na_position="last")

    from fleet_engine.gtfs_sync import build_gtfs_allocation

    alloc_df = build_gtfs_allocation()
    alloc_map: dict[str, dict] = (
        {str(row["bus_id"]): row for row in alloc_df.to_dict("records")}
        if not alloc_df.empty
        else {}
    )

    items = []
    for r in filtered.itertuples(index=False):
        a = alloc_map.get(str(r.bus_id), {})
        items.append(
            FleetRiskItem(
                bus_id=str(r.bus_id),
                day=int(r.day),
                risk_score=float(r.risk_score),
                risk_band=r.risk_band,
                verification_status=str(getattr(r, "verification_status", "verified")),
                tyre_alert_level=r.tyre_alert_level,
                tyre_message=str(r.tyre_message),
                top_reason_1=str(r.top_reason_1),
                top_reason_2=str(r.top_reason_2),
                top_reason_3=str(r.top_reason_3),
                delta=None if pd.isna(r.delta) else float(r.delta),
                gtfs_route_id=str(a.get("gtfs_route_id", "")),
                route_short_name=str(a.get("gtfs_short_name", "")),
                route_long_name=str(a.get("gtfs_long_name", "")),
                first_departure_time=str(a.get("first_departure_time", "")),
                stops_count=int(a.get("stops_count", 0)),
                bus_daily_trips=int(a.get("bus_daily_trips", 0)),
            )
        )
    return FleetRiskResponse(
        banner=BANNER_TEXT,
        day=selected_day,
        count=len(items),
        items=items,
    )


@router.get("/api/fleet/export")
def export_fleet_risk_csv(
    day: int | None = Query(default=None),
    band: str | None = Query(default=None),
) -> Response:
    """Export the ranked fleet queue for a given day (and optional band) as CSV."""
    store = get_store()
    selected_day = _resolve_day(store, day)
    filtered = store.risk_df.loc[store.risk_df["day"] == selected_day].copy()
    if band and band.strip().lower() not in ("", "all"):
        filtered = filtered.loc[
            filtered["risk_band"].str.lower() == band.strip().lower()
        ]
    filtered = filtered.sort_values(by="risk_score", ascending=False)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "rank",
            "bus_id",
            "day",
            "risk_score",
            "risk_band",
            "delta",
            "verification_status",
            "top_reason_1",
            "top_reason_2",
            "top_reason_3",
        ]
    )
    for rank, r in enumerate(filtered.itertuples(index=False), start=1):
        delta_val = "" if pd.isna(r.delta) else f"{float(r.delta):.1f}"
        writer.writerow(
            [
                rank,
                r.bus_id,
                int(r.day),
                f"{float(r.risk_score):.1f}",
                r.risk_band,
                delta_val,
                getattr(r, "verification_status", "verified"),
                r.top_reason_1,
                r.top_reason_2,
                r.top_reason_3,
            ]
        )

    suffix = f"_{band.lower()}" if band and band.strip().lower() not in ("", "all") else ""
    filename = f"fleet_risk_day_{selected_day}{suffix}.csv"
    return Response(
        content=buf.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/api/buses/{bus_id}", response_model=BusDetailResponse)
def get_bus_detail(bus_id: str) -> BusDetailResponse:
    """Return latest risk, top-3 reasons, full risk history, and recent feedback for a bus."""
    store = get_store()
    _require_bus(store, bus_id)

    bus_df = store.risk_df.loc[store.risk_df["bus_id"] == bus_id].sort_values("day")
    history = [
        BusRiskPoint(
            day=int(r.day),
            risk_score=float(r.risk_score),
            risk_band=r.risk_band,
            verification_status=str(getattr(r, "verification_status", "verified")),
            top_reason_1=str(r.top_reason_1),
            top_reason_2=str(r.top_reason_2),
            top_reason_3=str(r.top_reason_3),
        )
        for r in bus_df.itertuples(index=False)
    ]
    feedback_rows = [FeedbackItem(**item) for item in list_feedback(bus_id=bus_id)]
    return BusDetailResponse(
        banner=BANNER_TEXT,
        bus_id=bus_id,
        latest=history[-1],
        risk_history=history,
        recent_feedback=feedback_rows,
    )


@router.get("/api/buses/{bus_id}/job-card", response_model=JobCardResponse)
def get_bus_job_card(
    bus_id: str,
    day: int | None = Query(default=None),
) -> JobCardResponse:
    """Return risk summary, top 3 reasons, and an illustrative inspection checklist."""
    store = get_store()
    _require_bus(store, bus_id)
    selected_day = _resolve_day(store, day)

    row_df = store.risk_df.loc[
        (store.risk_df["bus_id"] == bus_id) & (store.risk_df["day"] == selected_day)
    ]
    if row_df.empty:
        raise HTTPException(
            status_code=404,
            detail=f"No scored record for bus '{bus_id}' on day {selected_day}.",
        )
    row = row_df.iloc[0]
    reasons = [str(row["top_reason_1"]), str(row["top_reason_2"]), str(row["top_reason_3"])]
    return JobCardResponse(
        banner=BANNER_TEXT,
        bus_id=bus_id,
        day=selected_day,
        risk_score=float(row["risk_score"]),
        risk_band=row["risk_band"],
        verification_status=str(row.get("verification_status", "verified")),
        model_version=str(store.metadata.get("model_version", "unknown")),
        top_reasons=reasons,
        checklist_disclaimer="illustrative, validate with depot staff",
        checklist=_build_checklist(reasons),
    )


@router.get("/api/buses/{bus_id}/sensors", response_model=BusSensorsResponse)
def get_bus_sensors(
    bus_id: str,
    days: int = Query(default=60, ge=1, le=365),
) -> BusSensorsResponse:
    """Return daily values and bus baseline (mean +/- 2 std from t-45..t-15) for 6 sensors."""
    store = get_store()
    _require_bus(store, bus_id)

    bus_sensors = store.sensors_df.loc[store.sensors_df["bus_id"] == bus_id].sort_values("day")
    if bus_sensors.empty:
        raise HTTPException(
            status_code=404,
            detail=f"No sensor readings found for bus '{bus_id}'.",
        )
    window_df = bus_sensors.tail(days)

    series_list: list[SensorSeries] = []
    for sensor in EVENT_STUDY_SENSORS:
        pts = [
            SensorBaselinePoint(
                day=int(row["day"]),
                value=round(float(row[sensor]), 3),
                baseline_mean=round(float(row[f"{sensor}__base_mean"]), 3),
                baseline_lower=round(float(row[f"{sensor}__base_lower"]), 3),
                baseline_upper=round(float(row[f"{sensor}__base_upper"]), 3),
            )
            for _, row in window_df.iterrows()
        ]
        series_list.append(SensorSeries(sensor=sensor, points=pts))

    return BusSensorsResponse(
        banner=BANNER_TEXT,
        bus_id=bus_id,
        days_requested=days,
        series=series_list,
    )


@router.get("/api/model/performance", response_model=ModelPerformanceResponse)
def get_model_performance() -> ModelPerformanceResponse:
    """Return headline test metrics, baseline comparisons, ablations, and plot paths."""
    store = get_store()
    if not store.comparison_table:
        raise HTTPException(
            status_code=404,
            detail="Model performance report not found. Run `python -m fleet_engine.evaluate`.",
        )
    headline = store.comparison_table[0]
    return ModelPerformanceResponse(
        banner=BANNER_TEXT,
        headline_model=headline.model,
        pr_auc=headline.pr_auc,
        roc_auc=headline.roc_auc,
        event_recall=headline.event_recall,
        median_lead_time_days=headline.median_lead_time_days,
        alerts_per_day=headline.alerts_per_day,
        precision_at_top5=headline.precision_at_top5,
        comparison_table=store.comparison_table,
        ablation_results=store.ablation_results,
        group_kfold_results=store.group_kfold_results,
        plot_paths=store.plot_paths,
    )


@router.get("/api/model/importance", response_model=ModelImportanceResponse)
def get_model_importance() -> ModelImportanceResponse:
    """Return global test-set permutation importance."""
    store = get_store()
    return ModelImportanceResponse(
        banner=BANNER_TEXT,
        items=store.importance_items,
    )


@router.get("/api/feedback", response_model=FeedbackListResponse)
def get_feedback(bus_id: str | None = Query(default=None)) -> FeedbackListResponse:
    """Return append-only mechanic feedback entries from SQLite."""
    items = [FeedbackItem(**row) for row in list_feedback(bus_id=bus_id)]
    return FeedbackListResponse(banner=BANNER_TEXT, items=items)


@router.post("/api/feedback", response_model=FeedbackItem, status_code=201)
def post_feedback(payload: FeedbackCreate) -> FeedbackItem:
    """Append an immutable mechanic feedback row stamped with model_version & risk_score."""
    store = get_store()
    _require_bus(store, payload.bus_id)
    risk_score = _lookup_risk_score(store, payload.bus_id, payload.day)
    model_version = str(store.metadata.get("model_version", "unknown"))
    try:
        record = insert_feedback(
            bus_id=payload.bus_id,
            day=payload.day,
            decision=payload.decision,
            inspection_outcome=payload.inspection_outcome,
            schedule_tier=payload.schedule_tier,
            officer_role=payload.officer_role,
            officer_code=payload.officer_code,
            note=payload.note,
            supersedes_id=payload.supersedes_id,
            model_version=model_version,
            risk_score_at_decision=risk_score,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if payload.inspection_outcome in ("fault_confirmed", "no_fault_found"):
        mapped = "True alert" if payload.inspection_outcome == "fault_confirmed" else "False alarm"
        decisions.save(
            "bus",
            f"{payload.bus_id}:{payload.day}",
            mapped,
            payload.note.strip(),
            {
                "bus_id": payload.bus_id,
                "day": int(payload.day),
                "risk_score": float(risk_score) if risk_score is not None else None,
                "model_name": model_version,
                "source": "fleet_health_feedback",
                "disposition": record["decision"],
            },
        )
    return FeedbackItem(**record)


@router.get("/api/buses/{bus_id}/tyres", response_model=BusTyresResponse)
def get_bus_tyres(
    bus_id: str,
    days: int = Query(default=60, ge=1, le=365),
) -> BusTyresResponse:
    """Return per-tyre daily series, causal baseline, status, and plain-English message."""
    store = get_store()
    _require_bus(store, bus_id)
    if store.tyre_status_df.empty:
        raise HTTPException(
            status_code=404,
            detail="Tyre status table not found. Run `python -m fleet_engine.tyre_monitor`.",
        )

    sub = store.tyre_status_df.loc[store.tyre_status_df["bus_id"] == bus_id]
    if sub.empty:
        raise HTTPException(status_code=404, detail=f"No tyre readings for bus '{bus_id}'.")

    max_day = int(sub["day"].max())
    min_day = max_day - days + 1
    window = sub.loc[sub["day"] >= min_day].sort_values("day")

    series_list: list[TyrePositionSeries] = []
    for pos in TYRE_POSITIONS:
        pos_df = window.loc[window["tyre_position"] == pos]
        points = [
            TyrePoint(
                day=int(r.day),
                pressure_kpa=float(r.pressure_kpa),
                baseline_kpa=float(r.baseline_kpa),
                pct_below=float(r.pct_below),
                status=str(r.status),
                dual_mismatch=bool(r.dual_mismatch),
                message=str(r.message),
            )
            for r in pos_df.itertuples(index=False)
        ]
        series_list.append(TyrePositionSeries(tyre_position=pos, points=points))

    return BusTyresResponse(
        banner=BANNER_TEXT,
        bus_id=bus_id,
        days_requested=days,
        series=series_list,
    )


@router.get("/api/buses/{bus_id}/tyre-history", response_model=BusTyreHistoryResponse)
def get_bus_tyre_history(bus_id: str) -> BusTyreHistoryResponse:
    """Return tyre events, inspection statuses, and condition flags for a bus."""
    store = get_store()
    _require_bus(store, bus_id)

    hist_rows: list[TyreHistoryRecord] = []
    if not store.tyre_history_df.empty:
        h_df = store.tyre_history_df.loc[store.tyre_history_df["bus_id"] == bus_id]
        for r in h_df.itertuples(index=False):
            hist_rows.append(
                TyreHistoryRecord(
                    tyre_position=str(r.tyre_position),
                    last_event_day=None if pd.isna(r.last_event_day) else int(r.last_event_day),
                    cause=str(r.cause),
                    inspection_status=str(r.inspection_status),
                    flag=str(r.flag),
                    message=str(r.message),
                    event_count_180d=int(r.event_count_180d),
                )
            )

    ev_rows: list[TyreEventRecord] = []
    if not store.tyre_events_df.empty:
        e_df = store.tyre_events_df.loc[
            store.tyre_events_df["bus_id"] == bus_id
        ].sort_values("day")
        for r in e_df.itertuples(index=False):
            ev_rows.append(
                TyreEventRecord(
                    day=int(r.day),
                    tyre_position=str(r.tyre_position),
                    cause=str(r.cause),
                    inspection_status=str(r.inspection_status),
                    resolution_day=None if pd.isna(r.resolution_day) else int(r.resolution_day),
                )
            )

    return BusTyreHistoryResponse(
        banner=BANNER_TEXT,
        bus_id=bus_id,
        history=hist_rows,
        events=ev_rows,
    )


def _compute_whatif_snapshot(
    store: DataStore,
    bus_engine_df: pd.DataFrame,
    bus_tyre_df: pd.DataFrame,
    bus_id: str,
    day: int,
) -> WhatIfSnapshot:
    """Recompute engine score, top-3 SHAP reasons, and tyre statuses in memory."""
    feat_df = build_feature_table(bus_engine_df, drop_incomplete_horizon=False)
    row_feat = feat_df.loc[feat_df["day"] == day].reset_index(drop=True)
    if row_feat.empty:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot score bus '{bus_id}' on day {day} (warm-up or breakdown row).",
        )
    scored = score_dataframe(
        target_df=row_feat,
        feature_cols=store.feature_cols,
        calibrated_model=store.rf_calibrated,
        underlying_rf=store.underlying_rf,
        high_thresh=store.high_threshold,
        medium_thresh=store.medium_threshold,
    ).iloc[0]

    tyre_statuses: list[WhatIfTyreStatus] = []
    if not bus_tyre_df.empty:
        bus_ev = (
            store.tyre_events_df.loc[store.tyre_events_df["bus_id"] == bus_id]
            if not store.tyre_events_df.empty
            else pd.DataFrame()
        )
        t_stat = monitor_tyre_pressures(bus_tyre_df, events_df=bus_ev)
        day_stat = t_stat.loc[t_stat["day"] == day]
        for r in day_stat.itertuples(index=False):
            tyre_statuses.append(
                WhatIfTyreStatus(
                    tyre_position=str(r.tyre_position),
                    pressure_kpa=float(r.pressure_kpa),
                    baseline_kpa=float(r.baseline_kpa),
                    status=str(r.status),
                    message=str(r.message),
                )
            )

    return WhatIfSnapshot(
        risk_score=float(scored["risk_score"]),
        risk_band=scored["risk_band"],
        top_reasons=[
            str(scored["top_reason_1"]),
            str(scored["top_reason_2"]),
            str(scored["top_reason_3"]),
        ],
        tyre_statuses=tyre_statuses,
    )


@router.post("/api/whatif", response_model=WhatIfResponse)
def post_whatif(payload: WhatIfRequest) -> WhatIfResponse:
    """Simulate sensor/tyre overrides in memory only (never modifies files or SQLite)."""
    store = get_store()
    _require_bus(store, payload.bus_id)
    if store.rf_calibrated is None or store.underlying_rf is None:
        raise HTTPException(status_code=503, detail="Trained model artifacts not loaded.")

    # Validate sensor names and plausible ranges -> HTTP 400
    for sensor_name, value in payload.overrides.items():
        if sensor_name not in WHATIF_VALID_RANGES:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Unknown sensor '{sensor_name}'. Allowed: "
                    f"{sorted(WHATIF_VALID_RANGES.keys())}"
                ),
            )
        lo, hi = WHATIF_VALID_RANGES[sensor_name]
        if not (lo <= float(value) <= hi):
            raise HTTPException(
                status_code=400,
                detail=f"Value {value} for '{sensor_name}' outside plausible range [{lo}, {hi}].",
            )

    # Copy strictly in memory (never mutating store DataFrames or disk files)
    bus_eng_before = store.raw_df.loc[store.raw_df["bus_id"] == payload.bus_id].copy(deep=True)
    bus_eng_after = bus_eng_before.copy(deep=True)

    bus_tyre_before = (
        store.tyre_raw_df.loc[store.tyre_raw_df["bus_id"] == payload.bus_id].copy(deep=True)
        if not store.tyre_raw_df.empty
        else pd.DataFrame()
    )
    bus_tyre_after = bus_tyre_before.copy(deep=True)

    win_start = payload.day - payload.apply_to_last_n_days + 1
    win_end = payload.day

    for sensor_name, value in payload.overrides.items():
        if sensor_name in TYRE_POSITIONS:
            if not bus_tyre_after.empty:
                m = (bus_tyre_after["day"] >= win_start) & (bus_tyre_after["day"] <= win_end)
                bus_tyre_after.loc[m, sensor_name] = float(value)
        elif sensor_name in bus_eng_after.columns:
            m = (bus_eng_after["day"] >= win_start) & (bus_eng_after["day"] <= win_end)
            bus_eng_after.loc[m, sensor_name] = float(value)

    before_snap = _compute_whatif_snapshot(
        store, bus_eng_before, bus_tyre_before, payload.bus_id, payload.day
    )
    after_snap = _compute_whatif_snapshot(
        store, bus_eng_after, bus_tyre_after, payload.bus_id, payload.day
    )

    return WhatIfResponse(
        banner=BANNER_TEXT,
        bus_id=payload.bus_id,
        day=payload.day,
        apply_to_last_n_days=payload.apply_to_last_n_days,
        before=before_snap,
        after=after_snap,
    )


def _record_puncture_resolution_to_tyre_history(
    store: DataStore,
    bus_id: str,
    tyre_position: str,
    inspection_status: str,
    cause_hint: str,
) -> None:
    """Append resolved puncture event to tyre condition history (never touches engine ML labels)."""
    if store.tyre_raw_df.empty:
        return
    latest_day = int(store.tyre_raw_df["day"].max())
    cause = "external_puncture" if cause_hint == "external" else "puncture"
    res_day = None if inspection_status == "pending" else latest_day

    new_row = pd.DataFrame(
        [
            {
                "bus_id": bus_id,
                "day": latest_day,
                "leak_start_day": latest_day,
                "tyre_position": tyre_position,
                "cause": cause,
                "inspection_status": inspection_status,
                "resolution_day": res_day,
            }
        ]
    )
    if store.tyre_events_df.empty:
        store.tyre_events_df = new_row
    else:
        store.tyre_events_df = pd.concat([store.tyre_events_df, new_row], ignore_index=True)

    store.tyre_history_df = build_tyre_history(
        store.tyre_raw_df, store.tyre_events_df, as_of_day=latest_day
    )
    store.tyre_events_df.to_csv(TYRE_EVENTS_PATH, index=False)
    store.tyre_history_df.to_parquet(TYRE_HISTORY_PATH, index=False)


@router.post("/api/incidents", response_model=IncidentItem, status_code=201)
def create_incident(payload: IncidentCreate) -> IncidentItem:
    """Report a new incident; falls back to PositionProvider last ping if lat/lon omitted."""
    store = get_store()
    _require_bus(store, payload.bus_id)

    if payload.tyre_position is not None and payload.tyre_position not in TYRE_POSITIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid tyre_position '{payload.tyre_position}'. Expected one of {TYRE_POSITIONS}.",
        )

    if payload.lat is not None and payload.lon is not None:
        lat, lon = float(payload.lat), float(payload.lon)
        loc_source = "driver_gps"
    else:
        ping = store.position_provider.get_last_position(payload.bus_id)
        if ping is None:
            raise HTTPException(
                status_code=400,
                detail=f"lat/lon missing and no last known ping found for bus '{payload.bus_id}'.",
            )
        lat, lon = ping.lat, ping.lon
        loc_source = "last_known_ping"

    latest_day = store.available_days[-1] if store.available_days else 0
    risk_score = _lookup_risk_score(store, payload.bus_id, latest_day)
    model_version = str(store.metadata.get("model_version", "unknown"))

    created = insert_incident(
        bus_id=payload.bus_id,
        incident_type=payload.incident_type,
        tyre_position=payload.tyre_position,
        cause_hint=payload.cause_hint,
        reported_by_code=payload.reported_by_code,
        lat=lat,
        lon=lon,
        location_source=loc_source,
        note=payload.note,
        model_version=model_version,
        risk_score_at_report=risk_score,
    )
    return IncidentItem(**created)


@router.get("/api/incidents", response_model=IncidentListResponse)
def get_incidents(status: str | None = Query(default=None)) -> IncidentListResponse:
    """List incidents newest-first, optionally filtered by status."""
    rows = [IncidentItem(**r) for r in list_incidents(status=status)]
    return IncidentListResponse(banner=BANNER_TEXT, items=rows)


@router.get("/api/incidents/{incident_id}", response_model=IncidentItem)
def get_incident_by_id(incident_id: int) -> IncidentItem:
    """Fetch a single incident and its append-only status log."""
    record = get_incident(incident_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found.")
    return IncidentItem(**record)


@router.post("/api/incidents/{incident_id}/status", response_model=IncidentItem)
def post_incident_status(
    incident_id: int,
    payload: IncidentStatusUpdate,
) -> IncidentItem:
    """Transition incident status and append to status log; syncs resolved punctures to tyre history."""
    store = get_store()
    if payload.backup_bus_id is not None:
        _require_bus(store, payload.backup_bus_id)

    updated = update_incident_status(
        incident_id=incident_id,
        status=payload.status,
        officer_code=payload.officer_code,
        backup_bus_id=payload.backup_bus_id,
        inspection_status=payload.inspection_status,
        note=payload.note,
    )
    if updated is None:
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found.")

    if (
        payload.status == "resolved"
        and updated["incident_type"] == "puncture"
        and updated["tyre_position"]
    ):
        insp = payload.inspection_status or "pending"
        _record_puncture_resolution_to_tyre_history(
            store=store,
            bus_id=str(updated["bus_id"]),
            tyre_position=str(updated["tyre_position"]),
            inspection_status=insp,
            cause_hint=str(updated["cause_hint"]),
        )

    return IncidentItem(**updated)


@router.get("/api/incidents/{incident_id}/backup-options", response_model=BackupOptionsResponse)
def get_backup_options(incident_id: int) -> BackupOptionsResponse:
    """Return up to 3 spare, non-High-risk buses ranked by approximate distance and Module 1 risk."""
    store = get_store()
    inc = get_incident(incident_id)
    if inc is None:
        raise HTTPException(status_code=404, detail=f"Incident {incident_id} not found.")

    if store.roster_df.empty:
        return BackupOptionsResponse(
            banner=BANNER_TEXT,
            incident_id=incident_id,
            incident_bus_id=str(inc["bus_id"]),
            options=[],
        )

    inc_bus = str(inc["bus_id"])
    inc_lat, inc_lon = float(inc["lat"]), float(inc["lon"])
    latest_day = store.available_days[-1]
    latest_risk = store.risk_df.loc[store.risk_df["day"] == latest_day].set_index("bus_id")

    spare_buses = store.roster_df.loc[
        (store.roster_df["status"] == "spare") & (store.roster_df["bus_id"] != inc_bus),
        "bus_id",
    ].tolist()

    candidates: list[BackupOption] = []
    for bid in spare_buses:
        if bid not in latest_risk.index:
            continue
        r_row = latest_risk.loc[bid]
        band = str(r_row["risk_band"])
        if band == "High":
            continue
        pos = store.position_provider.get_last_position(str(bid))
        if pos is None:
            continue
        dist_km = haversine_km(inc_lat, inc_lon, pos.lat, pos.lon)
        eta_min = max(1, int(round((dist_km / BACKUP_AVG_SPEED_KMPH) * 60.0)))
        candidates.append(
            BackupOption(
                bus_id=str(bid),
                roster_status="spare",
                distance_km=round(dist_km, 2),
                eta_minutes=eta_min,
                eta_label="approximate",
                risk_score=float(r_row["risk_score"]),
                risk_band=band,  # type: ignore[arg-type]
            )
        )

    candidates.sort(key=lambda c: (c.distance_km, c.risk_score))
    return BackupOptionsResponse(
        banner=BANNER_TEXT,
        incident_id=incident_id,
        incident_bus_id=inc_bus,
        options=candidates[:BACKUP_MAX_OPTIONS],
    )


@router.delete("/api/feedback/{feedback_id}")
def delete_feedback_blocked(feedback_id: int) -> None:
    """Reject DELETE requests because the feedback table is strictly append-only."""
    raise HTTPException(
        status_code=405,
        detail=(
            f"Feedback record {feedback_id} cannot be deleted. "
            "The feedback log is append-only; submit a correction with supersedes_id."
        ),
    )


@router.get("/api/buses/{bus_id}/oil", response_model=BusOilResponse)
def get_bus_oil(bus_id: str) -> BusOilResponse:
    """Return per-bus oil-change forecast (OEM-capped) and logged oil changes."""
    from fleet_engine.oil_model import OIL_FORECAST_PATH

    store = get_store()
    _require_bus(store, bus_id)
    if not OIL_FORECAST_PATH.exists():
        raise HTTPException(
            status_code=503,
            detail="Oil forecast not found. Run `python -m fleet_engine.oil_model`.",
        )
    df = pd.read_parquet(OIL_FORECAST_PATH)
    sub = df.loc[df["bus_id"] == bus_id]
    if sub.empty:
        raise HTTPException(status_code=404, detail=f"No oil forecast found for bus '{bus_id}'.")
    r = sub.iloc[0]
    logged = [OilChangeItem(**item) for item in list_oil_changes(bus_id)]
    last_day = int(r["last_changed_day"])
    as_of = int(r["as_of_day"])
    km_since = float(r["km_since_service"])
    hrs_since = float(r["hours_since_service"])
    rem_p10 = float(r["remaining_km_p10"])
    rem_p50 = float(r["remaining_km_p50"])
    rem_p90 = float(r["remaining_km_p90"])
    oem_rem = float(r["oem_remaining_km"])
    rec_day = int(r["recommended_change_day"])
    safe_day = int(r["latest_safe_day"])
    oem_day = int(r["oem_cap_day"])
    reason = str(r["reason"])

    if logged:
        newest_logged_day = max(item.day for item in logged)
        if newest_logged_day > last_day:
            from fleet_engine.config import OEM_OIL_INTERVAL_KM

            last_day = newest_logged_day
            days_ago = max(0, as_of - last_day)
            km_per_day = max(1.0, float(r.get("planned_km_per_day", 180.0)))
            km_since = round(days_ago * km_per_day, 2)
            hrs_since = round(days_ago * (km_per_day / 18.0), 2)
            oem_rem = round(max(0.0, OEM_OIL_INTERVAL_KM - km_since), 2)
            rem_p90 = oem_rem
            rem_p50 = oem_rem
            rem_p10 = round(oem_rem * 0.9, 2)
            oem_days = int(oem_rem // km_per_day)
            rec_day = as_of + oem_days
            safe_day = as_of + min(oem_days, int(rem_p10 // km_per_day))
            oem_day = as_of + oem_days
            reason = f"Oil change logged on day {last_day}. Reset toward OEM limit ({OEM_OIL_INTERVAL_KM:.0f} km)."

    return BusOilResponse(
        banner=BANNER_TEXT,
        bus_id=bus_id,
        as_of_day=as_of,
        last_changed_day=last_day,
        last_changed_days_ago=max(0, as_of - last_day),
        km_since_service=km_since,
        hours_since_service=hrs_since,
        remaining_km_p10=rem_p10,
        remaining_km_p50=rem_p50,
        remaining_km_p90=rem_p90,
        oem_remaining_km=oem_rem,
        recommended_change_day=rec_day,
        latest_safe_day=safe_day,
        oem_cap_day=oem_day,
        reason=reason,
        data_note=str(r["data_note"]),
        logged_changes=logged,
    )


@router.post("/api/buses/{bus_id}/oil-change", response_model=OilChangeItem, status_code=201)
def post_bus_oil_change(bus_id: str, payload: OilChangeCreate) -> OilChangeItem:
    """Append an immutable oil-change record for a bus on a given day."""
    store = get_store()
    _require_bus(store, bus_id)
    record = insert_oil_change(
        bus_id=bus_id,
        day=payload.day,
        officer_code=payload.officer_code,
        note=payload.note,
    )
    return OilChangeItem(**record)


@router.get("/api/buses/{bus_id}/ops", response_model=BusOpsResponse)
def get_bus_ops(bus_id: str) -> BusOpsResponse:
    """Return Today's duty and Diesel forecast card data for a bus (synthetic)."""
    from fleet_engine.config import BUS_MASTER_PATH, DUTY_ROSTER_PATH, OSM_PLAN_PATH
    from fleet_engine.fuel_model import FUEL_FORECAST_PATH
    from fleet_engine.make_ops_data import load_osm_routes

    store = get_store()
    _require_bus(store, bus_id)
    if not (BUS_MASTER_PATH.exists() and DUTY_ROSTER_PATH.exists() and FUEL_FORECAST_PATH.exists()):
        raise HTTPException(status_code=503, detail="Ops data or fuel forecast missing.")

    master = pd.read_csv(BUS_MASTER_PATH)
    roster = pd.read_csv(DUTY_ROSTER_PATH)
    fuel_fc = pd.read_parquet(FUEL_FORECAST_PATH)
    route_names = {r["route_id"]: r["route_name"] for r in load_osm_routes(OSM_PLAN_PATH)}

    m_row = master.loc[master["bus_id"] == bus_id].iloc[0]
    r_sub = roster.loc[roster["bus_id"] == bus_id].sort_values("day")
    r_row = r_sub.iloc[-1]
    f_row = fuel_fc.loc[fuel_fc["bus_id"] == bus_id].iloc[0]

    route_id = str(r_row["route_id"])
    trip_timings: list[str] = []
    trips_day: int | None = None
    from fleet_engine.config import DATA_DIR

    trips_path = DATA_DIR / "routes" / "trips.csv"
    if trips_path.exists():
        trips_df = pd.read_csv(trips_path)
        bt = trips_df.loc[trips_df["bus_id"] == bus_id]
        if not bt.empty:
            trips_day = int(bt["day"].max())
            day_trips = bt.loc[bt["day"] == trips_day].sort_values("start_time")
            trip_timings = day_trips["start_time"].astype(str).tolist()
            if "route_id" in day_trips.columns and not day_trips.empty:
                route_id = str(day_trips["route_id"].iloc[0])

    return BusOpsResponse(
        banner=BANNER_TEXT,
        bus_id=bus_id,
        day=int(r_row["day"]),
        duty=BusDutyInfo(
            route_id=route_id,
            route_name=route_names.get(route_id, route_id),
            status=str(r_row["status"]),
            running_hours=float(r_row["running_hours"]),
            planned_km=float(r_row["km_run"]),
            round_trips=float(r_row["round_trips"]),
            trip_timings=trip_timings,
            trips_day=trips_day,
            data_note=str(r_row.get("data_note", "synthetic")),
        ),
        diesel=BusDieselInfo(
            tank_capacity_l=float(m_row["tank_capacity_l"]),
            p10_litres=float(f_row["p10_litres"]),
            p50_litres=float(f_row["p50_litres"]),
            p90_litres=float(f_row["p90_litres"]),
            current_tank_level_l=float(f_row["current_tank_level_l"]),
            projected_tank_end_l=float(f_row["projected_tank_end_l"]),
            refuel_needed_by_day=int(f_row["refuel_needed_by_day"]),
            fuel_anomaly=bool(f_row["fuel_anomaly"]),
            last_actual_litres=float(f_row["last_actual_litres"]),
            data_note=str(f_row.get("data_note", "synthetic")),
        ),
    )


@router.get("/api/fleet/ops-summary", response_model=FleetOpsSummaryResponse)
def get_fleet_ops_summary() -> FleetOpsSummaryResponse:
    """Return healthy spare buses, avg L/km, refuel-today list, and oil-due-soon list."""
    from fleet_engine.config import DUTY_ROSTER_PATH
    from fleet_engine.fuel_model import FUEL_FORECAST_PATH
    from fleet_engine.oil_model import OIL_FORECAST_PATH

    store = get_store()
    latest_day = int(store.available_days[-1]) if store.available_days else 0
    latest_risk = store.risk_df.loc[store.risk_df["day"] == latest_day]
    low_risk_buses = set(latest_risk.loc[latest_risk["risk_band"] == "Low", "bus_id"].astype(str))

    route_by_bus: dict[str, str] = {}
    spare_buses: set[str] = set()
    if DUTY_ROSTER_PATH.exists():
        roster = pd.read_csv(DUTY_ROSTER_PATH)
        last_roster = roster.sort_values(["bus_id", "day"]).groupby("bus_id", as_index=False).tail(1)
        for r in last_roster.itertuples(index=False):
            route_by_bus[str(r.bus_id)] = str(r.route_id)
            if str(r.status) == "spare":
                spare_buses.add(str(r.bus_id))
    # Also include roster.csv spares so Route Planner sees available healthy spare pool
    if not store.roster_df.empty:
        extra_spares = store.roster_df.loc[store.roster_df["status"] == "spare", "bus_id"].astype(str)
        spare_buses.update(extra_spares.tolist())

    healthy_spare = sorted(low_risk_buses & spare_buses)

    avg_l_per_km = 1.07
    refuel_today: list[OpsFlagBus] = []
    if FUEL_FORECAST_PATH.exists() and DUTY_ROSTER_PATH.exists():
        fc = pd.read_parquet(FUEL_FORECAST_PATH)
        roster = pd.read_csv(DUTY_ROSTER_PATH)
        last_km = roster.sort_values(["bus_id", "day"]).groupby("bus_id", as_index=False).tail(1)
        merged = fc.merge(last_km[["bus_id", "km_run"]], on="bus_id", how="left")
        total_km = float(merged["km_run"].fillna(0.0).sum())
        if total_km > 0:
            avg_l_per_km = round(float(merged["p50_litres"].sum()) / total_km, 3)

        for r in fc.itertuples(index=False):
            if (
                int(r.refuel_needed_by_day) <= int(r.as_of_day) + 1
                or float(r.projected_tank_end_l) <= 0.15 * float(r.tank_capacity_l)
            ):
                refuel_today.append(
                    OpsFlagBus(
                        bus_id=str(r.bus_id),
                        route_id=route_by_bus.get(str(r.bus_id), "—"),
                        detail=f"Tank projected {float(r.projected_tank_end_l):.0f} L (refuel by day {int(r.refuel_needed_by_day)})",
                        value=float(r.projected_tank_end_l),
                    )
                )
        refuel_today.sort(key=lambda x: x.value)

    oil_due_soon: list[OpsFlagBus] = []
    if OIL_FORECAST_PATH.exists():
        ofc = pd.read_parquet(OIL_FORECAST_PATH)
        for r in ofc.itertuples(index=False):
            days_left = int(r.latest_safe_day) - int(r.as_of_day)
            rec_left = int(r.recommended_change_day) - int(r.as_of_day)
            if days_left <= 7 or rec_left <= 10:
                oil_due_soon.append(
                    OpsFlagBus(
                        bus_id=str(r.bus_id),
                        route_id=route_by_bus.get(str(r.bus_id), "—"),
                        detail=f"Recommended day {int(r.recommended_change_day)} (safe by {int(r.latest_safe_day)})",
                        value=float(r.remaining_km_p50),
                    )
                )
        oil_due_soon.sort(key=lambda x: x.value)

    return FleetOpsSummaryResponse(
        banner=BANNER_TEXT,
        day=latest_day,
        healthy_spare_buses=healthy_spare,
        fleet_avg_l_per_km=avg_l_per_km,
        refuel_today=refuel_today[:15],
        oil_due_soon=oil_due_soon[:15],
        data_note="synthetic",
    )


@router.post("/api/buses/{bus_id}/ops-whatif", response_model=OpsWhatIfResponse)
def post_bus_ops_whatif(bus_id: str, payload: OpsWhatIfRequest) -> OpsWhatIfResponse:
    """In-memory fuel & oil scenario simulation (never modifies files or SQLite)."""
    from fleet_engine.config import DUTY_ROSTER_PATH, OEM_OIL_INTERVAL_KM
    from fleet_engine.fuel_model import FUEL_FORECAST_PATH
    from fleet_engine.oil_model import OIL_FORECAST_PATH

    store = get_store()
    _require_bus(store, bus_id)

    fc = pd.read_parquet(FUEL_FORECAST_PATH)
    ofc = pd.read_parquet(OIL_FORECAST_PATH)
    roster = pd.read_csv(DUTY_ROSTER_PATH)

    f_row = fc.loc[fc["bus_id"] == bus_id].iloc[0]
    o_row = ofc.loc[ofc["bus_id"] == bus_id].iloc[0]
    r_row = roster.loc[roster["bus_id"] == bus_id].sort_values("day").iloc[-1]

    base_km = max(1.0, float(r_row["km_run"]))
    km_new = float(payload.planned_km_tomorrow) if payload.planned_km_tomorrow is not None else base_km
    tank_new = (
        float(payload.tank_level_l)
        if payload.tank_level_l is not None
        else float(f_row["current_tank_level_l"])
    )
    tank_cap = float(f_row["tank_capacity_l"])
    tank_new = max(0.0, min(tank_cap, tank_new))
    scale = km_new / base_km

    p10 = round(float(f_row["p10_litres"]) * scale, 2)
    p50 = round(float(f_row["p50_litres"]) * scale, 2)
    p90 = round(float(f_row["p90_litres"]) * scale, 2)
    proj_end = round(max(0.0, tank_new - p50), 2)
    as_of = int(f_row["as_of_day"])
    refuel_days = int(tank_new // p50) if p50 > 0 else 99
    refuel_by = as_of + 1 + refuel_days

    days_ago_new = (
        int(payload.oil_changed_days_ago)
        if payload.oil_changed_days_ago is not None
        else int(o_row["last_changed_days_ago"])
    )
    km_per_day = max(1.0, float(o_row["planned_km_per_day"]))
    sim_km_since = days_ago_new * km_per_day
    oem_rem = max(0.0, OEM_OIL_INTERVAL_KM - sim_km_since)
    # Shift original p50/p10 ratio linearly while strictly respecting OEM cap
    orig_oem = max(1.0, float(o_row["oem_remaining_km"]))
    wear_ratio = min(1.0, float(o_row["remaining_km_p50"]) / orig_oem)
    p10_ratio = min(wear_ratio, float(o_row["remaining_km_p10"]) / orig_oem)

    rem_p50 = round(min(oem_rem, oem_rem * wear_ratio), 2)
    rem_p10 = round(min(rem_p50, oem_rem * p10_ratio), 2)
    oem_days = int(oem_rem // km_per_day)
    rec_days = min(oem_days, int(rem_p50 // km_per_day))
    safe_days = min(oem_days, int(rem_p10 // km_per_day))

    return OpsWhatIfResponse(
        banner=BANNER_TEXT,
        bus_id=bus_id,
        day=as_of,
        planned_km_tomorrow=round(km_new, 2),
        tank_level_l=round(tank_new, 2),
        oil_changed_days_ago=days_ago_new,
        p10_litres=p10,
        p50_litres=p50,
        p90_litres=p90,
        projected_tank_end_l=proj_end,
        refuel_needed_by_day=refuel_by,
        remaining_km_p10=rem_p10,
        remaining_km_p50=rem_p50,
        recommended_change_day=as_of + rec_days,
        latest_safe_day=as_of + safe_days,
        oem_cap_day=as_of + oem_days,
    )


@router.get("/api/model/ops-reports", response_model=OpsModelReportsResponse)
def get_ops_model_reports() -> OpsModelReportsResponse:
    """Return fuel_report.md and oil_report.md text for the Model Results page."""
    from fleet_engine.fuel_model import FUEL_REPORT_PATH
    from fleet_engine.oil_model import OIL_REPORT_PATH

    fuel_md = FUEL_REPORT_PATH.read_text(encoding="utf-8") if FUEL_REPORT_PATH.exists() else ""
    oil_md = OIL_REPORT_PATH.read_text(encoding="utf-8") if OIL_REPORT_PATH.exists() else ""
    return OpsModelReportsResponse(
        banner=BANNER_TEXT,
        fuel_report_md=fuel_md,
        oil_report_md=oil_md,
        data_note="synthetic",
    )


@router.get("/api/gtfs/summary")
def api_gtfs_summary() -> dict:
    """Return Vijayawada GTFS counts and APCRDA/CMP/JICA demand-weight methodology."""
    from fleet_engine.gtfs_loader import get_gtfs_summary

    return get_gtfs_summary()


@router.get("/api/gtfs/routes")
def api_gtfs_routes(
    search: str = Query(default=""),
    limit: int = Query(default=400, ge=1, le=500),
) -> dict:
    """Search across all Vijayawada GTFS routes with assigned Fleet Health bus counts."""
    from fleet_engine.gtfs_loader import list_gtfs_routes
    from fleet_engine.gtfs_sync import build_gtfs_allocation

    res = list_gtfs_routes(search=search, limit=limit)
    alloc = build_gtfs_allocation()
    counts: dict[str, list[str]] = {}
    if not alloc.empty:
        for r in alloc.itertuples(index=False):
            counts.setdefault(str(r.gtfs_route_id), []).append(str(r.bus_id))
    for item in res["items"]:
        buses = counts.get(item["route_id"], [])
        item["assigned_buses"] = buses
        item["assigned_bus_count"] = len(buses)
    # Show routes with assigned Fleet Health buses first when not searching
    if not search.strip():
        res["items"].sort(
            key=lambda x: (x["assigned_bus_count"], x["trips_count"], x["stops_count"]),
            reverse=True,
        )
    return res


@router.get("/api/gtfs/routes/{route_id}/detail")
def api_gtfs_route_detail(
    route_id: str,
    hour: int = Query(default=15, ge=0, le=23),
    weekend: bool = Query(default=False),
) -> dict:
    """Return real GTFS shape polyline, stops, assigned buses, live load & traffic curve."""
    from fleet_engine.gtfs_loader import get_route_detail
    from fleet_engine.gtfs_sync import get_buses_for_gtfs_route
    from fleet_engine.passenger_sim import simulate_route_trip
    from fleet_engine.traffic_model import predict_hourly_curve, predict_trip_duration

    detail = get_route_detail(route_id)
    if detail is None:
        raise HTTPException(status_code=404, detail=f"GTFS route '{route_id}' not found.")

    assigned_buses = get_buses_for_gtfs_route(detail["route_id"])
    traffic_now = predict_trip_duration(
        length_km=detail["length_km"] or 10.0,
        stop_count=detail["stops_count"] or 8,
        hour=hour,
        weekend=weekend,
    )
    hourly_curve = predict_hourly_curve(
        length_km=detail["length_km"] or 10.0,
        stop_count=detail["stops_count"] or 8,
        weekend=weekend,
    )
    passengers = simulate_route_trip(
        route_id=detail["route_id"],
        seats=52,
        hour=hour,
        minute=0,
        weekend=weekend,
    )
    return {
        **detail,
        "assigned_buses": assigned_buses,
        "traffic": traffic_now,
        "hourly_traffic": hourly_curve,
        "passengers": passengers,
    }


@router.get("/api/traffic/predict")
def api_traffic_predict(
    route_id: str = Query(default="301"),
    hour: int = Query(default=15, ge=0, le=23),
    minute: int = Query(default=0, ge=0, le=59),
    weekend: bool = Query(default=False),
) -> dict:
    """Return ML-predicted trip duration & 5 AM-11 PM congestion curve for a route."""
    from fleet_engine.gtfs_loader import get_route_detail
    from fleet_engine.traffic_model import predict_hourly_curve, predict_trip_duration

    detail = get_route_detail(route_id)
    km = detail["length_km"] if detail and detail["length_km"] > 0 else 15.0
    stops = detail["stops_count"] if detail and detail["stops_count"] > 0 else 12
    return {
        "route_id": detail["route_id"] if detail else route_id,
        "route_name": detail["route_long_name"] if detail else route_id,
        "selected": predict_trip_duration(km, stops, hour=hour, minute=minute, weekend=weekend),
        "afternoon_3pm": predict_trip_duration(km, stops, hour=15, minute=0, weekend=weekend),
        "evening_6pm": predict_trip_duration(km, stops, hour=18, minute=0, weekend=weekend),
        "hourly": predict_hourly_curve(km, stops, weekend=weekend),
    }


@router.get("/api/buses/{bus_id}/synced")
def api_bus_synced(
    bus_id: str,
    hour: int = Query(default=15, ge=0, le=23),
    weekend: bool = Query(default=False),
) -> dict:
    """Return unified GTFS route, stops, trips/day, live passengers & traffic timings for a bus."""
    from fleet_engine.gtfs_sync import get_bus_allocation
    from fleet_engine.passenger_sim import simulate_route_trip
    from fleet_engine.traffic_model import predict_hourly_curve, predict_trip_duration

    store = get_store()
    _require_bus(store, bus_id)
    alloc = get_bus_allocation(bus_id)
    if alloc is None:
        raise HTTPException(status_code=404, detail=f"No GTFS allocation found for '{bus_id}'.")

    km = float(alloc["length_km"]) or 15.0
    stops = int(alloc["all_stops_count"]) or 10
    traffic_selected = predict_trip_duration(km, stops, hour=hour, weekend=weekend)
    traffic_3pm = predict_trip_duration(km, stops, hour=15, weekend=weekend)
    traffic_6pm = predict_trip_duration(km, stops, hour=18, weekend=weekend)
    hourly = predict_hourly_curve(km, stops, weekend=weekend)
    passengers = simulate_route_trip(
        route_id=str(alloc["gtfs_route_id"]),
        seats=int(alloc["seats"]),
        hour=hour,
        minute=0,
        weekend=weekend,
        bus_id=bus_id,
    )
    return {
        **alloc,
        "traffic": traffic_selected,
        "compare_3pm": traffic_3pm,
        "compare_6pm": traffic_6pm,
        "hourly_traffic": hourly,
        "live_passengers": {
            "peak_occupancy": passengers["peak_occupancy"],
            "peak_load_pct": passengers["peak_load_pct"],
            "crowding": passengers["crowding"],
            "total_boardings": passengers["total_boardings"],
            "period": passengers["period"],
        },
    }


@router.get("/api/passengers/live")
def api_passengers_live(
    hour: int | None = Query(default=None, ge=0, le=23),
    minute: int | None = Query(default=None, ge=0, le=59),
    weekend: bool | None = Query(default=None),
) -> dict:
    """Return live simulated anonymous APC/ETM occupancy per bus and per route."""
    from fleet_engine.passenger_sim import simulate_live_fleet_passengers

    return simulate_live_fleet_passengers(hour=hour, minute=minute, weekend=weekend)


@router.get("/api/passengers/route/{route_id}")
def api_passengers_route(
    route_id: str,
    hour: int = Query(default=8, ge=0, le=23),
    minute: int = Query(default=30, ge=0, le=59),
    weekend: bool = Query(default=False),
    seats: int = Query(default=52, ge=10, le=120),
) -> dict:
    """Return stop-by-stop simulated anonymous boarding/alighting counts for a route."""
    from fleet_engine.passenger_sim import simulate_route_trip

    return simulate_route_trip(
        route_id=route_id,
        seats=seats,
        hour=hour,
        minute=minute,
        weekend=weekend,
    )

app.include_router(router)
