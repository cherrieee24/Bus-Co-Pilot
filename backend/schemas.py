"""Pydantic schemas for the Bus Co-Pilot Fleet Health FastAPI backend."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

BANNER_TEXT = "Synthetic data. Decision-support only."

RiskBand = Literal["Low", "Medium", "High"]
CanonicalDecision = Literal[
    "schedule_docking",
    "monitor_next_schedule",
    "hold_off_road",
    "dismiss_false_alert",
]
AcceptedDecision = Literal[
    "schedule_docking",
    "monitor_next_schedule",
    "hold_off_road",
    "dismiss_false_alert",
    "confirmed",
    "dismissed",
]
InspectionOutcome = Literal["pending", "fault_confirmed", "no_fault_found"]
OfficerRole = Literal[
    "Mechanical Foreman",
    "Asst. Mechanical Foreman",
    "Asst. Works Superintendent",
    "Depot Manager",
]


class HealthResponse(BaseModel):
    status: str = "ok"
    banner: str = BANNER_TEXT
    rows_loaded: int = 0
    model_version: str = "unknown"
    trained_at_utc: str = "unknown"
    incident_counts: dict[str, int] = Field(default_factory=dict)


class DaysResponse(BaseModel):
    banner: str = BANNER_TEXT
    min_day: int
    max_day: int
    days: list[int]


class RiskBandCounts(BaseModel):
    High: int
    Medium: int
    Low: int


class TopMover(BaseModel):
    bus_id: str
    risk_score: float
    previous_risk_score: float
    delta: float


class FleetSummaryResponse(BaseModel):
    banner: str = BANNER_TEXT
    day: int
    total_buses: int
    band_counts: RiskBandCounts
    mean_risk: float
    top_mover: TopMover | None


class FleetRiskItem(BaseModel):
    bus_id: str
    day: int
    risk_score: float
    risk_band: RiskBand
    verification_status: str = "verified"
    tyre_alert_level: Literal["none", "watch", "critical"] = "none"
    tyre_message: str = ""
    top_reason_1: str
    top_reason_2: str
    top_reason_3: str
    delta: float | None
    gtfs_route_id: str = ""
    route_short_name: str = ""
    route_long_name: str = ""
    first_departure_time: str = ""
    stops_count: int = 0
    bus_daily_trips: int = 0


class FleetRiskResponse(BaseModel):
    banner: str = BANNER_TEXT
    day: int
    count: int
    items: list[FleetRiskItem]


class FeedbackCreate(BaseModel):
    bus_id: str = Field(..., min_length=1)
    day: int = Field(..., ge=0)
    decision: AcceptedDecision
    inspection_outcome: InspectionOutcome = "pending"
    schedule_tier: str = Field(default="", max_length=64)
    officer_role: OfficerRole = "Mechanical Foreman"
    officer_code: str = Field(default="MF-00", max_length=32)
    note: str = Field(default="", max_length=1000)
    supersedes_id: int | None = Field(default=None, ge=1)


class FeedbackItem(BaseModel):
    id: int
    bus_id: str
    day: int
    decision: str
    inspection_outcome: str
    schedule_tier: str
    officer_role: str
    officer_code: str
    note: str
    supersedes_id: int | None
    model_version: str
    risk_score_at_decision: float | None
    created_at_utc: str
    # Backward-compat alias for older frontend components
    created_at: str = ""


class FeedbackListResponse(BaseModel):
    banner: str = BANNER_TEXT
    items: list[FeedbackItem]


class BusRiskPoint(BaseModel):
    day: int
    risk_score: float
    risk_band: RiskBand
    verification_status: str = "verified"
    top_reason_1: str
    top_reason_2: str
    top_reason_3: str


class BusDetailResponse(BaseModel):
    banner: str = BANNER_TEXT
    bus_id: str
    latest: BusRiskPoint
    risk_history: list[BusRiskPoint]
    recent_feedback: list[FeedbackItem]


class SensorBaselinePoint(BaseModel):
    day: int
    value: float
    baseline_mean: float
    baseline_lower: float
    baseline_upper: float


class SensorSeries(BaseModel):
    sensor: str
    points: list[SensorBaselinePoint]


class BusSensorsResponse(BaseModel):
    banner: str = BANNER_TEXT
    bus_id: str
    days_requested: int
    series: list[SensorSeries]


class ChecklistItem(BaseModel):
    subsystem: str
    check: str
    priority: Literal["High", "Medium", "Standard"]


class JobCardResponse(BaseModel):
    banner: str = BANNER_TEXT
    bus_id: str
    day: int
    risk_score: float
    risk_band: RiskBand
    verification_status: str
    model_version: str
    top_reasons: list[str]
    checklist_disclaimer: str
    checklist: list[ChecklistItem]


class GovernancePrinciple(BaseModel):
    principle: str
    implementation: str


class GovernanceResponse(BaseModel):
    banner: str = BANNER_TEXT
    title: str
    framework: str
    synthetic_data_disclosure: str
    personal_data_statement: str
    principles_mapping: list[GovernancePrinciple]
    known_limitations: list[str]
    metadata: dict[str, Any] = Field(default_factory=dict)


class ModelComparisonRow(BaseModel):
    model: str
    threshold: str
    pr_auc: float
    roc_auc: float
    precision: float
    recall: float
    event_recall: str
    median_lead_time_days: float | None
    alerts_per_day: float
    precision_at_top5: float


class AblationRow(BaseModel):
    feature_set: str
    n_features: int
    pr_auc: float
    roc_auc: float
    event_recall: str
    median_lead_time_days: float | None
    alerts_per_day: float
    precision_at_top5: float


class GroupKFoldRow(BaseModel):
    model: str
    purged_ts_mean: float
    purged_ts_std: float
    group_kfold_mean: float
    group_kfold_std: float


class ModelPerformanceResponse(BaseModel):
    banner: str = BANNER_TEXT
    headline_model: str
    pr_auc: float
    roc_auc: float
    event_recall: str
    median_lead_time_days: float | None
    alerts_per_day: float
    precision_at_top5: float
    comparison_table: list[ModelComparisonRow]
    ablation_results: list[AblationRow]
    group_kfold_results: list[GroupKFoldRow]
    plot_paths: dict[str, str]


class ImportanceItem(BaseModel):
    feature: str
    importance_mean: float
    importance_std: float


class ModelImportanceResponse(BaseModel):
    banner: str = BANNER_TEXT
    items: list[ImportanceItem]


class TyrePoint(BaseModel):
    day: int
    pressure_kpa: float
    baseline_kpa: float
    pct_below: float
    status: str
    dual_mismatch: bool
    message: str


class TyrePositionSeries(BaseModel):
    tyre_position: str
    points: list[TyrePoint]


class BusTyresResponse(BaseModel):
    banner: str = BANNER_TEXT
    bus_id: str
    days_requested: int
    series: list[TyrePositionSeries]


class TyreHistoryRecord(BaseModel):
    tyre_position: str
    last_event_day: int | None
    cause: str
    inspection_status: str
    flag: str
    message: str
    event_count_180d: int


class TyreEventRecord(BaseModel):
    day: int
    tyre_position: str
    cause: str
    inspection_status: str
    resolution_day: int | None


class BusTyreHistoryResponse(BaseModel):
    banner: str = BANNER_TEXT
    bus_id: str
    history: list[TyreHistoryRecord]
    events: list[TyreEventRecord]


class WhatIfRequest(BaseModel):
    bus_id: str = Field(..., min_length=1)
    day: int = Field(..., ge=0)
    overrides: dict[str, float] = Field(default_factory=dict)
    apply_to_last_n_days: int = Field(default=1, ge=1, le=60)


class WhatIfTyreStatus(BaseModel):
    tyre_position: str
    pressure_kpa: float
    baseline_kpa: float
    status: str
    message: str


class WhatIfSnapshot(BaseModel):
    risk_score: float
    risk_band: RiskBand
    top_reasons: list[str]
    tyre_statuses: list[WhatIfTyreStatus]


class WhatIfResponse(BaseModel):
    banner: str = BANNER_TEXT
    bus_id: str
    day: int
    apply_to_last_n_days: int
    before: WhatIfSnapshot
    after: WhatIfSnapshot


IncidentType = Literal["puncture", "engine_failure", "accident", "other"]
CauseHint = Literal["external", "internal", "unknown"]
IncidentStatus = Literal["reported", "acknowledged", "backup_dispatched", "resolved"]
TyreInspectionStatus = Literal["pending", "inspected_ok", "repaired", "replaced"]


class IncidentCreate(BaseModel):
    bus_id: str = Field(..., min_length=1)
    incident_type: IncidentType
    tyre_position: str | None = None
    cause_hint: CauseHint = "unknown"
    reported_by_code: str = Field(default="DRV-00", max_length=32)
    lat: float | None = None
    lon: float | None = None
    note: str = Field(default="", max_length=1000)


class IncidentStatusUpdate(BaseModel):
    status: IncidentStatus
    officer_code: str = Field(default="CTRL-00", max_length=32)
    backup_bus_id: str | None = None
    inspection_status: TyreInspectionStatus | None = None
    note: str = Field(default="", max_length=1000)


class IncidentStatusLogItem(BaseModel):
    log_id: int
    incident_id: int
    status: IncidentStatus
    backup_bus_id: str | None
    inspection_status: str | None
    officer_code: str
    note: str
    created_at_utc: str


class IncidentItem(BaseModel):
    incident_id: int
    bus_id: str
    incident_type: IncidentType
    tyre_position: str | None
    cause_hint: CauseHint
    reported_by_code: str
    lat: float
    lon: float
    location_source: Literal["driver_gps", "last_known_ping"]
    note: str
    status: IncidentStatus
    backup_bus_id: str | None
    inspection_status: str | None
    created_at_utc: str
    updated_at_utc: str
    model_version: str
    risk_score_at_report: float | None
    status_log: list[IncidentStatusLogItem] = Field(default_factory=list)


class IncidentListResponse(BaseModel):
    banner: str = BANNER_TEXT
    items: list[IncidentItem]


class BackupOption(BaseModel):
    bus_id: str
    roster_status: str
    distance_km: float
    eta_minutes: int
    eta_label: str = "approximate"
    risk_score: float
    risk_band: RiskBand


class BackupOptionsResponse(BaseModel):
    banner: str = BANNER_TEXT
    incident_id: int
    incident_bus_id: str
    options: list[BackupOption]


class OilChangeCreate(BaseModel):
    day: int = Field(..., ge=0)
    officer_code: str = Field(default="MF-00", max_length=32)
    note: str = Field(default="", max_length=500)


class OilChangeItem(BaseModel):
    id: int
    bus_id: str
    day: int
    service_type: str
    officer_code: str
    note: str
    created_at_utc: str


class BusOilResponse(BaseModel):
    banner: str = BANNER_TEXT
    bus_id: str
    as_of_day: int
    last_changed_day: int
    last_changed_days_ago: int
    km_since_service: float
    hours_since_service: float
    remaining_km_p10: float
    remaining_km_p50: float
    remaining_km_p90: float
    oem_remaining_km: float
    recommended_change_day: int
    latest_safe_day: int
    oem_cap_day: int
    reason: str
    data_note: str
    logged_changes: list[OilChangeItem] = Field(default_factory=list)


class BusDutyInfo(BaseModel):
    route_id: str
    route_name: str
    status: str
    running_hours: float
    planned_km: float
    round_trips: float
    trip_timings: list[str] = Field(default_factory=list)
    trips_day: int | None = None
    data_note: str = "synthetic"


class BusDieselInfo(BaseModel):
    tank_capacity_l: float
    p10_litres: float
    p50_litres: float
    p90_litres: float
    current_tank_level_l: float
    projected_tank_end_l: float
    refuel_needed_by_day: int
    fuel_anomaly: bool
    last_actual_litres: float
    data_note: str = "synthetic"


class BusOpsResponse(BaseModel):
    banner: str = BANNER_TEXT
    bus_id: str
    day: int
    duty: BusDutyInfo
    diesel: BusDieselInfo


class OpsFlagBus(BaseModel):
    bus_id: str
    route_id: str
    detail: str
    value: float


class FleetOpsSummaryResponse(BaseModel):
    banner: str = BANNER_TEXT
    day: int
    healthy_spare_buses: list[str]
    fleet_avg_l_per_km: float
    refuel_today: list[OpsFlagBus]
    oil_due_soon: list[OpsFlagBus]
    data_note: str = "synthetic"


class OpsWhatIfRequest(BaseModel):
    planned_km_tomorrow: float | None = Field(default=None, ge=0.0, le=2000.0)
    tank_level_l: float | None = Field(default=None, ge=0.0, le=1000.0)
    oil_changed_days_ago: int | None = Field(default=None, ge=0, le=365)


class OpsWhatIfResponse(BaseModel):
    banner: str = BANNER_TEXT
    bus_id: str
    day: int
    planned_km_tomorrow: float
    tank_level_l: float
    oil_changed_days_ago: int
    p10_litres: float
    p50_litres: float
    p90_litres: float
    projected_tank_end_l: float
    refuel_needed_by_day: int
    remaining_km_p10: float
    remaining_km_p50: float
    recommended_change_day: int
    latest_safe_day: int
    oem_cap_day: int
    note: str = "In-memory simulation only. Nothing was saved. Synthetic data."


class OpsModelReportsResponse(BaseModel):
    banner: str = BANNER_TEXT
    fuel_report_md: str
    oil_report_md: str
    data_note: str = "synthetic"
