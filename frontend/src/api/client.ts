import type {
  BackupOptionsResponse,
  BusDetailResponse,
  BusOilResponse,
  BusOpsResponse,
  BusSensorsResponse,
  BusSyncedResponse,
  BusTyreHistoryResponse,
  BusTyresResponse,
  DaysResponse,
  FeedbackCreate,
  FeedbackItem,
  FeedbackListResponse,
  FleetOpsSummaryResponse,
  FleetRiskResponse,
  FleetSummaryResponse,
  GovernanceResponse,
  GtfsRouteDetailResponse,
  GtfsRoutesResponse,
  GtfsSummaryResponse,
  HealthResponse,
  IncidentCreate,
  IncidentItem,
  IncidentListResponse,
  IncidentStatusUpdate,
  JobCardResponse,
  LivePassengersResponse,
  ModelImportanceResponse,
  ModelPerformanceResponse,
  OpsModelReportsResponse,
  OpsWhatIfRequest,
  OpsWhatIfResponse,
  RouteDecisionRecord,
  RouteDecisionRequest,
  RouteSuggestion,
  RoutesResponse,
  WhatIfRequest,
  WhatIfResponse,
} from '../types';

const API_BASE = '/api';

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = (await res.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // ignore non-JSON error body
    }
    throw new Error(detail || `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export interface FleetRiskParams {
  day?: number;
  band?: string;
  search?: string;
  sort?: 'bus_id' | 'risk_score' | 'risk_band' | 'delta';
  order?: 'asc' | 'desc';
}

export const apiClient = {
  getHealth: () => requestJson<HealthResponse>('/health'),
  getGovernance: () => requestJson<GovernanceResponse>('/governance'),
  getDays: () => requestJson<DaysResponse>('/days'),
  getFleetSummary: (day?: number) =>
    requestJson<FleetSummaryResponse>(
      day !== undefined ? `/fleet/summary?day=${day}` : '/fleet/summary'
    ),
  getFleetRisk: (params: FleetRiskParams = {}) => {
    const qs = new URLSearchParams();
    if (params.day !== undefined) qs.set('day', String(params.day));
    if (params.band && params.band !== 'All') qs.set('band', params.band);
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.sort) qs.set('sort', params.sort);
    if (params.order) qs.set('order', params.order);
    const query = qs.toString();
    return requestJson<FleetRiskResponse>(`/fleet/risk${query ? `?${query}` : ''}`);
  },
  getBusDetail: (busId: string) =>
    requestJson<BusDetailResponse>(`/buses/${encodeURIComponent(busId)}`),
  getBusSensors: (busId: string, days = 60) =>
    requestJson<BusSensorsResponse>(`/buses/${encodeURIComponent(busId)}/sensors?days=${days}`),
  getBusJobCard: (busId: string, day?: number) =>
    requestJson<JobCardResponse>(
      `/buses/${encodeURIComponent(busId)}/job-card${day !== undefined ? `?day=${day}` : ''}`
    ),
  getBusTyres: (busId: string, days = 60) =>
    requestJson<BusTyresResponse>(`/buses/${encodeURIComponent(busId)}/tyres?days=${days}`),
  getBusTyreHistory: (busId: string) =>
    requestJson<BusTyreHistoryResponse>(`/buses/${encodeURIComponent(busId)}/tyre-history`),
  runWhatIf: (payload: WhatIfRequest) =>
    requestJson<WhatIfResponse>('/whatif', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getIncidents: (status?: string) =>
    requestJson<IncidentListResponse>(
      status && status !== 'all' ? `/incidents?status=${encodeURIComponent(status)}` : '/incidents'
    ),
  getIncidentDetail: (id: number) =>
    requestJson<IncidentItem>(`/incidents/${id}`),
  createIncident: (payload: IncidentCreate) =>
    requestJson<IncidentItem>('/incidents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateIncidentStatus: (id: number, payload: IncidentStatusUpdate) =>
    requestJson<IncidentItem>(`/incidents/${id}/status`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getBackupOptions: (id: number) =>
    requestJson<BackupOptionsResponse>(`/incidents/${id}/backup-options`),
  getFleetExportUrl: (day?: number, band?: string) => {
    const qs = new URLSearchParams();
    if (day !== undefined) qs.set('day', String(day));
    if (band && band !== 'All') qs.set('band', band);
    const query = qs.toString();
    return `${API_BASE}/fleet/export${query ? `?${query}` : ''}`;
  },
  getModelPerformance: () => requestJson<ModelPerformanceResponse>('/model/performance'),
  getModelImportance: () => requestJson<ModelImportanceResponse>('/model/importance'),
  getFeedback: (busId?: string) =>
    requestJson<FeedbackListResponse>(
      busId ? `/feedback?bus_id=${encodeURIComponent(busId)}` : '/feedback'
    ),
  createFeedback: (payload: FeedbackCreate) =>
    requestJson<FeedbackItem>('/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteFeedback: (id: number) =>
    requestJson<{ deleted: boolean; id: number }>(`/feedback/${id}`, {
      method: 'DELETE',
    }),
  getRoutes: () => requestJson<RoutesResponse>('/routes'),
  getSuggestions: () => requestJson<RouteSuggestion[]>('/suggestions'),
  decideRoute: (payload: RouteDecisionRequest) =>
    requestJson<RouteDecisionRecord | null>('/decisions/route', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRouteReportUrl: () => `${API_BASE}/report`,
  getBusOps: (busId: string) =>
    requestJson<BusOpsResponse>(`/buses/${encodeURIComponent(busId)}/ops`),
  getBusOil: (busId: string) =>
    requestJson<BusOilResponse>(`/buses/${encodeURIComponent(busId)}/oil`),
  logOilChange: (busId: string, payload: { day: number; officer_code?: string; note?: string }) =>
    requestJson<{ id: number; bus_id: string; day: number }>(`/buses/${encodeURIComponent(busId)}/oil-change`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getFleetOpsSummary: () => requestJson<FleetOpsSummaryResponse>('/fleet/ops-summary'),
  runOpsWhatIf: (busId: string, payload: OpsWhatIfRequest) =>
    requestJson<OpsWhatIfResponse>(`/buses/${encodeURIComponent(busId)}/ops-whatif`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getOpsModelReports: () => requestJson<OpsModelReportsResponse>('/model/ops-reports'),
  getGtfsSummary: () => requestJson<GtfsSummaryResponse>('/gtfs/summary'),
  getGtfsRoutes: (search = '', limit = 400) => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set('search', search.trim());
    qs.set('limit', String(limit));
    return requestJson<GtfsRoutesResponse>(`/gtfs/routes?${qs.toString()}`);
  },
  getGtfsRouteDetail: (routeId: string, hour = 15, weekend = false) =>
    requestJson<GtfsRouteDetailResponse>(
      `/gtfs/routes/${encodeURIComponent(routeId)}/detail?hour=${hour}&weekend=${weekend}`
    ),
  getBusSynced: (busId: string, hour = 15, weekend = false) =>
    requestJson<BusSyncedResponse>(
      `/buses/${encodeURIComponent(busId)}/synced?hour=${hour}&weekend=${weekend}`
    ),
  getLivePassengers: (params?: { hour?: number; minute?: number; weekend?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.hour !== undefined) qs.set('hour', String(params.hour));
    if (params?.minute !== undefined) qs.set('minute', String(params.minute));
    if (params?.weekend !== undefined) qs.set('weekend', String(params.weekend));
    const q = qs.toString();
    return requestJson<LivePassengersResponse>(`/passengers/live${q ? `?${q}` : ''}`);
  },
};
