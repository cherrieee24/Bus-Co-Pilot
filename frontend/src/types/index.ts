export type RiskBand = 'Low' | 'Medium' | 'High';

export type FeedbackDecision =
  | 'schedule_docking'
  | 'monitor_next_schedule'
  | 'hold_off_road'
  | 'dismiss_false_alert'
  | 'confirmed'
  | 'dismissed';

export interface HealthResponse {
  status: string;
  banner: string;
  rows_loaded?: number;
  model_version?: string;
  trained_at_utc?: string;
  incident_counts?: {
    external?: number;
    internal?: number;
    unknown?: number;
    total?: number;
  };
}

export interface GovernancePrinciple {
  principle: string;
  implementation: string;
}

export interface GovernanceResponse {
  banner: string;
  title: string;
  framework: string;
  synthetic_data_disclosure: string;
  personal_data_statement: string;
  principles_mapping: GovernancePrinciple[];
  known_limitations: string[];
  metadata: Record<string, unknown>;
}

export interface DaysResponse {
  banner: string;
  min_day: number;
  max_day: number;
  days: number[];
}

export interface RiskBandCounts {
  High: number;
  Medium: number;
  Low: number;
}

export interface TopMover {
  bus_id: string;
  risk_score: number;
  previous_risk_score: number;
  delta: number;
}

export interface FleetSummaryResponse {
  banner: string;
  day: number;
  total_buses: number;
  band_counts: RiskBandCounts;
  mean_risk: number;
  top_mover: TopMover | null;
}

export interface FleetRiskItem {
  bus_id: string;
  day: number;
  risk_score: number;
  risk_band: RiskBand;
  verification_status?: string;
  tyre_alert_level?: 'none' | 'watch' | 'critical';
  tyre_message?: string;
  top_reason_1: string;
  top_reason_2: string;
  top_reason_3: string;
  delta: number | null;
  gtfs_route_id?: string;
  route_short_name?: string;
  route_long_name?: string;
  first_departure_time?: string;
  stops_count?: number;
  bus_daily_trips?: number;
}

export interface FleetRiskResponse {
  banner: string;
  day: number;
  count: number;
  items: FleetRiskItem[];
}

export type InspectionOutcome = 'pending' | 'fault_confirmed' | 'no_fault_found';
export type OfficerRole =
  | 'Mechanical Foreman'
  | 'Asst. Mechanical Foreman'
  | 'Asst. Works Superintendent'
  | 'Depot Manager';

export interface FeedbackCreate {
  bus_id: string;
  day: number;
  decision: FeedbackDecision;
  inspection_outcome?: InspectionOutcome;
  schedule_tier?: string;
  officer_role?: OfficerRole;
  officer_code?: string;
  note?: string;
  supersedes_id?: number | null;
}

export interface ChecklistItem {
  subsystem: string;
  check: string;
  priority: 'High' | 'Medium' | 'Standard';
}

export interface JobCardResponse {
  banner: string;
  bus_id: string;
  day: number;
  risk_score: number;
  risk_band: RiskBand;
  verification_status: string;
  model_version: string;
  top_reasons: string[];
  checklist_disclaimer: string;
  checklist: ChecklistItem[];
}

export interface FeedbackItem {
  id: number;
  bus_id: string;
  day: number;
  decision: string;
  inspection_outcome?: string;
  schedule_tier?: string;
  officer_role?: string;
  officer_code?: string;
  note: string;
  supersedes_id?: number | null;
  model_version?: string;
  risk_score_at_decision?: number | null;
  created_at_utc?: string;
  created_at: string;
}

export interface FeedbackListResponse {
  banner: string;
  items: FeedbackItem[];
}

export interface BusRiskPoint {
  day: number;
  risk_score: number;
  risk_band: RiskBand;
  verification_status?: string;
  top_reason_1: string;
  top_reason_2: string;
  top_reason_3: string;
}

export interface BusDetailResponse {
  banner: string;
  bus_id: string;
  latest: BusRiskPoint;
  risk_history: BusRiskPoint[];
  recent_feedback: FeedbackItem[];
}

export interface SensorBaselinePoint {
  day: number;
  value: number;
  baseline_mean: number;
  baseline_lower: number;
  baseline_upper: number;
}

export interface SensorSeries {
  sensor: string;
  points: SensorBaselinePoint[];
}

export interface BusSensorsResponse {
  banner: string;
  bus_id: string;
  days_requested: number;
  series: SensorSeries[];
}

export interface ModelComparisonRow {
  model: string;
  threshold: string;
  pr_auc: number;
  roc_auc: number;
  precision: number;
  recall: number;
  event_recall: string;
  median_lead_time_days: number | null;
  alerts_per_day: number;
  precision_at_top5: number;
}

export interface AblationRow {
  feature_set: string;
  n_features: number;
  pr_auc: number;
  roc_auc: number;
  event_recall: string;
  median_lead_time_days: number | null;
  alerts_per_day: number;
  precision_at_top5: number;
}

export interface GroupKFoldRow {
  model: string;
  purged_ts_mean: number;
  purged_ts_std: number;
  group_kfold_mean: number;
  group_kfold_std: number;
}

export interface ModelPerformanceResponse {
  banner: string;
  headline_model: string;
  pr_auc: number;
  roc_auc: number;
  event_recall: string;
  median_lead_time_days: number | null;
  alerts_per_day: number;
  precision_at_top5: number;
  comparison_table: ModelComparisonRow[];
  ablation_results: AblationRow[];
  group_kfold_results: GroupKFoldRow[];
  plot_paths: Record<string, string>;
}

export interface ImportanceItem {
  feature: string;
  importance_mean: number;
  importance_std: number;
}

export interface ModelImportanceResponse {
  banner: string;
  items: ImportanceItem[];
}

export interface TyrePoint {
  day: number;
  pressure_kpa: number;
  baseline_kpa: number;
  pct_below: number;
  status: string;
  dual_mismatch: boolean;
  message: string;
}

export interface TyrePositionSeries {
  tyre_position: string;
  points: TyrePoint[];
}

export interface BusTyresResponse {
  banner: string;
  bus_id: string;
  days_requested: number;
  series: TyrePositionSeries[];
}

export interface TyreHistoryRecord {
  tyre_position: string;
  last_event_day: number | null;
  cause: string;
  inspection_status: string;
  flag: string;
  message: string;
  event_count_180d: number;
}

export interface TyreEventRecord {
  day: number;
  tyre_position: string;
  cause: string;
  inspection_status: string;
  resolution_day: number | null;
}

export interface BusTyreHistoryResponse {
  banner: string;
  bus_id: string;
  history: TyreHistoryRecord[];
  events: TyreEventRecord[];
}

export interface WhatIfRequest {
  bus_id: string;
  day: number;
  overrides: Record<string, number>;
  apply_to_last_n_days: number;
}

export interface WhatIfTyreStatus {
  tyre_position: string;
  pressure_kpa: number;
  baseline_kpa: number;
  status: string;
  message: string;
}

export interface WhatIfSnapshot {
  risk_score: number;
  risk_band: RiskBand;
  top_reasons: string[];
  tyre_statuses: WhatIfTyreStatus[];
}

export interface WhatIfResponse {
  banner: string;
  bus_id: string;
  day: number;
  apply_to_last_n_days: number;
  before: WhatIfSnapshot;
  after: WhatIfSnapshot;
}

export type IncidentType = 'puncture' | 'engine_failure' | 'accident' | 'other';
export type CauseHint = 'external' | 'internal' | 'unknown';
export type IncidentStatus = 'reported' | 'acknowledged' | 'backup_dispatched' | 'resolved';
export type TyreInspectionStatus = 'pending' | 'inspected_ok' | 'repaired' | 'replaced';

export interface IncidentCreate {
  bus_id: string;
  incident_type: IncidentType;
  tyre_position?: string | null;
  cause_hint?: CauseHint;
  reported_by_code?: string;
  lat?: number | null;
  lon?: number | null;
  note?: string;
}

export interface IncidentStatusUpdate {
  status: IncidentStatus;
  officer_code?: string;
  backup_bus_id?: string | null;
  inspection_status?: TyreInspectionStatus | null;
  note?: string;
}

export interface IncidentStatusLogItem {
  log_id: number;
  incident_id: number;
  status: IncidentStatus;
  backup_bus_id: string | null;
  inspection_status: string | null;
  officer_code: string;
  note: string;
  created_at_utc: string;
}

export interface IncidentItem {
  incident_id: number;
  bus_id: string;
  incident_type: IncidentType;
  tyre_position: string | null;
  cause_hint: CauseHint;
  reported_by_code: string;
  lat: number;
  lon: number;
  location_source: 'driver_gps' | 'last_known_ping';
  note: string;
  status: IncidentStatus;
  backup_bus_id: string | null;
  inspection_status: string | null;
  created_at_utc: string;
  updated_at_utc: string;
  model_version: string;
  risk_score_at_report: number | null;
  status_log: IncidentStatusLogItem[];
}

export interface IncidentListResponse {
  banner: string;
  items: IncidentItem[];
}

export interface BackupOption {
  bus_id: string;
  roster_status: string;
  distance_km: number;
  eta_minutes: number;
  eta_label: string;
  risk_score: number;
  risk_band: RiskBand;
}

export interface BackupOptionsResponse {
  banner: string;
  incident_id: number;
  incident_bus_id: string;
  options: BackupOption[];
}

/* ---------- Routes module (GET /api/routes, /api/suggestions, POST /api/decisions/route) ---------- */

export type RouteGroup = 'route' | 'stop' | 'none';
export type RouteDecisionValue = 'Accepted' | 'Accepted with edits' | 'Rejected' | 'Reopened';

export interface RouteLine {
  route_id: string;
  route_name: string;
  length_km: number;
  stops: [string, number, number][];
  lines: [number, number][][];
}

export interface RoutePlace {
  name: string;
  kind: string;
  lat: number;
  lon: number;
  group: RouteGroup;
  stop_km: number;
  route_km: number;
}

export interface RouteRoad {
  name: string;
  kind: string;
  km: number;
  none_km: number;
  lines: [number, number][][];
}

export interface RoutePair {
  routes: [string, string];
  shared_pct: number;
}

export interface RoutesResponse {
  routes: RouteLine[];
  places: RoutePlace[];
  roads: RouteRoad[];
  road_lines: {
    route?: [number, number][][];
    stop: [number, number][][];
    none: [number, number][][];
  };
  road_km: Record<RouteGroup, number>;
  stops: [number, number][];
  pairs: RoutePair[];
}

export interface RouteDecisionRecord {
  decision: Exclude<RouteDecisionValue, 'Reopened'>;
  note: string;
  made_at: string;
}

export interface RouteSuggestion {
  id: string;
  kind: 'Merge' | 'Add a stop' | 'Extend' | 'New route' | string;
  title: string;
  reason: string;
  check: string;
  routes: string[];
  length_km?: number;
  places: [string, number, number][];
  path?: [number, number][] | null;
  evidence: Record<string, string | number>;
  decision: RouteDecisionRecord | null;
}

export interface RouteDecisionRequest {
  id: string;
  decision: RouteDecisionValue;
  note?: string;
}

/* ---------- Ops (Duty, Diesel, Engine Oil, Sandbox, Reports) ---------- */

export interface BusOilResponse {
  banner: string;
  bus_id: string;
  as_of_day: number;
  last_changed_day: number;
  last_changed_days_ago: number;
  km_since_service: number;
  hours_since_service: number;
  remaining_km_p10: number;
  remaining_km_p50: number;
  remaining_km_p90: number;
  oem_remaining_km: number;
  recommended_change_day: number;
  latest_safe_day: number;
  oem_cap_day: number;
  reason: string;
  data_note: string;
  logged_changes: {
    id: number;
    bus_id: string;
    day: number;
    service_type: string;
    officer_code: string;
    note: string;
    created_at_utc: string;
  }[];
}

export interface BusOpsResponse {
  banner: string;
  bus_id: string;
  day: number;
  duty: {
    route_id: string;
    route_name: string;
    status: string;
    running_hours: number;
    planned_km: number;
    round_trips: number;
    trip_timings: string[];
    trips_day: number | null;
    data_note: string;
  };
  diesel: {
    tank_capacity_l: number;
    p10_litres: number;
    p50_litres: number;
    p90_litres: number;
    current_tank_level_l: number;
    projected_tank_end_l: number;
    refuel_needed_by_day: number;
    fuel_anomaly: boolean;
    last_actual_litres: number;
    data_note: string;
  };
}

export interface OpsFlagBus {
  bus_id: string;
  route_id: string;
  detail: string;
  value: number;
}

export interface FleetOpsSummaryResponse {
  banner: string;
  day: number;
  healthy_spare_buses: string[];
  fleet_avg_l_per_km: number;
  refuel_today: OpsFlagBus[];
  oil_due_soon: OpsFlagBus[];
  data_note: string;
}

export interface OpsWhatIfRequest {
  planned_km_tomorrow?: number;
  tank_level_l?: number;
  oil_changed_days_ago?: number;
}

export interface OpsWhatIfResponse {
  banner: string;
  bus_id: string;
  day: number;
  planned_km_tomorrow: number;
  tank_level_l: number;
  oil_changed_days_ago: number;
  p10_litres: number;
  p50_litres: number;
  p90_litres: number;
  projected_tank_end_l: number;
  refuel_needed_by_day: number;
  remaining_km_p10: number;
  remaining_km_p50: number;
  recommended_change_day: number;
  latest_safe_day: number;
  oem_cap_day: number;
  note: string;
}

export interface OpsModelReportsResponse {
  banner: string;
  fuel_report_md: string;
  oil_report_md: string;
  data_note: string;
}

/* ---------- Vijayawada GTFS & Live Anonymous Passenger Counts ---------- */

export interface GtfsSummaryResponse {
  source: string;
  source_label: string;
  routes_count: number;
  stops_count: number;
  trips_count: number;
  stop_times_count: number;
  shapes_points: number;
  demand_weight_source: string;
  trip_purpose_shares: Record<string, number>;
}

export interface GtfsRouteItem {
  route_id: string;
  route_short_name: string;
  route_long_name: string;
  trips_count: number;
  stops_count?: number;
  length_km?: number;
  assigned_buses?: string[];
  assigned_bus_count?: number;
}

export interface GtfsRoutesResponse {
  source: string;
  total: number;
  items: GtfsRouteItem[];
}

export interface TrafficPrediction {
  hour: number;
  minute: number;
  weekend: boolean;
  length_km: number;
  stop_count: number;
  avg_speed_kmph: number;
  predicted_duration_min: number;
  free_flow_min: number;
  traffic_delay_min: number;
  delay_ratio: number;
  traffic_level: 'Free flow' | 'Moderate traffic' | 'Heavy traffic' | string;
  reason: string;
  label?: string;
}

export interface GtfsStopItem {
  stop_id: string;
  stop_name: string;
  lat: number | null;
  lon: number | null;
  demand_weight: number;
  stop_category: string;
  scheduled_time?: string;
}

export interface GtfsBusAllocation {
  bus_id: string;
  osm_route_id: string;
  gtfs_route_id: string;
  gtfs_short_name: string;
  gtfs_long_name: string;
  stops_count: number;
  length_km: number;
  route_total_trips: number;
  bus_daily_trips: number;
  first_departure_time: string;
  seats: number;
  depot: string;
}

export interface GtfsRouteDetailResponse {
  route_id: string;
  route_short_name: string;
  route_long_name: string;
  trips_count: number;
  stops_count: number;
  length_km: number;
  shape_points: [number, number][];
  stops: GtfsStopItem[];
  departures: string[];
  assigned_buses: GtfsBusAllocation[];
  traffic: TrafficPrediction;
  hourly_traffic: TrafficPrediction[];
  passengers: {
    peak_occupancy: number;
    peak_load_pct: number;
    crowding: CrowdingBand;
    total_boardings: number;
    period: string;
  };
}

export interface BusSyncedResponse extends GtfsBusAllocation {
  all_stops_count: number;
  stops_preview: GtfsStopItem[];
  traffic: TrafficPrediction;
  compare_3pm: TrafficPrediction;
  compare_6pm: TrafficPrediction;
  hourly_traffic: TrafficPrediction[];
  live_passengers: {
    peak_occupancy: number;
    peak_load_pct: number;
    crowding: CrowdingBand;
    total_boardings: number;
    period: string;
  };
}

export type CrowdingBand = 'Seats available' | 'Busy' | 'Full' | 'Overcrowded';

export interface LiveBusPassenger {
  bus_id: string;
  route_id: string;
  current_stop: string;
  boarded: number;
  alighted: number;
  occupancy: number;
  seats: number;
  load_pct: number;
  crowding: CrowdingBand;
}

export interface LiveRoutePassengerSummary {
  route_id: string;
  active_buses: number;
  avg_occupancy: number;
  avg_load_pct: number;
  crowding: CrowdingBand;
  overcrowded_buses: number;
}

export interface LivePassengersResponse {
  timestamp: string;
  hour: number;
  minute: number;
  weekend: boolean;
  period: string;
  buses: LiveBusPassenger[];
  route_summary: LiveRoutePassengerSummary[];
  overcrowded_routes: string[];
}
