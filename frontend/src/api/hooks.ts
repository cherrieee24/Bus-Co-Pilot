import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, type FleetRiskParams } from './client';

export function useHealth() {
  return useQuery({ queryKey: ['health'], queryFn: apiClient.getHealth });
}

export function useGovernance() {
  return useQuery({ queryKey: ['governance'], queryFn: apiClient.getGovernance });
}

export function useDays() {
  return useQuery({ queryKey: ['days'], queryFn: apiClient.getDays });
}

export function useFleetSummary(day?: number) {
  return useQuery({
    queryKey: ['fleet-summary', day],
    queryFn: () => apiClient.getFleetSummary(day),
    enabled: day !== undefined,
  });
}

export function useFleetRisk(params: FleetRiskParams) {
  return useQuery({
    queryKey: ['fleet-risk', params],
    queryFn: () => apiClient.getFleetRisk(params),
    enabled: params.day !== undefined,
  });
}

export function useBusDetail(busId?: string) {
  return useQuery({
    queryKey: ['bus-detail', busId],
    queryFn: () => apiClient.getBusDetail(busId!),
    enabled: Boolean(busId),
  });
}

export function useBusSensors(busId?: string, days = 60) {
  return useQuery({
    queryKey: ['bus-sensors', busId, days],
    queryFn: () => apiClient.getBusSensors(busId!, days),
    enabled: Boolean(busId),
  });
}

export function useBusJobCard(busId?: string, day?: number) {
  return useQuery({
    queryKey: ['bus-job-card', busId, day],
    queryFn: () => apiClient.getBusJobCard(busId!, day),
    enabled: Boolean(busId),
  });
}

export function useBusTyres(busId?: string, days = 60) {
  return useQuery({
    queryKey: ['bus-tyres', busId, days],
    queryFn: () => apiClient.getBusTyres(busId!, days),
    enabled: Boolean(busId),
  });
}

export function useBusTyreHistory(busId?: string) {
  return useQuery({
    queryKey: ['bus-tyre-history', busId],
    queryFn: () => apiClient.getBusTyreHistory(busId!),
    enabled: Boolean(busId),
  });
}

export function useWhatIf() {
  return useMutation({
    mutationFn: apiClient.runWhatIf,
  });
}

export function useIncidents(status?: string, refetchInterval: number | false = 15_000) {
  return useQuery({
    queryKey: ['incidents', status ?? 'all'],
    queryFn: () => apiClient.getIncidents(status),
    refetchInterval,
  });
}

export function useIncidentDetail(id?: number) {
  return useQuery({
    queryKey: ['incident-detail', id],
    queryFn: () => apiClient.getIncidentDetail(id!),
    enabled: id !== undefined,
    refetchInterval: 15_000,
  });
}

export function useBackupOptions(id?: number) {
  return useQuery({
    queryKey: ['backup-options', id],
    queryFn: () => apiClient.getBackupOptions(id!),
    enabled: id !== undefined,
  });
}

export function useCreateIncident() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: apiClient.createIncident,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['incidents'] });
      void queryClient.invalidateQueries({ queryKey: ['health'] });
    },
  });
}

export function useUpdateIncidentStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Parameters<typeof apiClient.updateIncidentStatus>[1] }) =>
      apiClient.updateIncidentStatus(id, payload),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ['incidents'] });
      void queryClient.invalidateQueries({ queryKey: ['incident-detail', vars.id] });
      void queryClient.invalidateQueries({ queryKey: ['bus-tyre-history'] });
      void queryClient.invalidateQueries({ queryKey: ['fleet-risk'] });
    },
  });
}

export function useModelPerformance() {
  return useQuery({
    queryKey: ['model-performance'],
    queryFn: apiClient.getModelPerformance,
  });
}

export function useModelImportance() {
  return useQuery({
    queryKey: ['model-importance'],
    queryFn: apiClient.getModelImportance,
  });
}

export function useFeedback(busId?: string) {
  return useQuery({
    queryKey: ['feedback', busId ?? 'all'],
    queryFn: () => apiClient.getFeedback(busId),
  });
}

export function useCreateFeedback() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: apiClient.createFeedback,
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['feedback'] });
      void queryClient.invalidateQueries({ queryKey: ['bus-detail', variables.bus_id] });
    },
  });
}

export function useDeleteFeedback(busId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: apiClient.deleteFeedback,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['feedback'] });
      if (busId) {
        void queryClient.invalidateQueries({ queryKey: ['bus-detail', busId] });
      }
    },
  });
}

export function useRoutes() {
  return useQuery({ queryKey: ['routes'], queryFn: apiClient.getRoutes });
}

export function useSuggestions() {
  return useQuery({ queryKey: ['route-suggestions'], queryFn: apiClient.getSuggestions });
}

export function useDecideRoute() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: apiClient.decideRoute,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['route-suggestions'] });
    },
  });
}

export function useBusOps(busId?: string) {
  return useQuery({
    queryKey: ['bus-ops', busId],
    queryFn: () => apiClient.getBusOps(busId!),
    enabled: Boolean(busId),
  });
}

export function useBusOil(busId?: string) {
  return useQuery({
    queryKey: ['bus-oil', busId],
    queryFn: () => apiClient.getBusOil(busId!),
    enabled: Boolean(busId),
  });
}

export function useLogOilChange(busId?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: { day: number; officer_code?: string; note?: string }) =>
      apiClient.logOilChange(busId!, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['bus-oil', busId] });
      void queryClient.invalidateQueries({ queryKey: ['fleet-ops-summary'] });
    },
  });
}

export function useFleetOpsSummary() {
  return useQuery({
    queryKey: ['fleet-ops-summary'],
    queryFn: apiClient.getFleetOpsSummary,
  });
}

export function useOpsWhatIf(busId?: string) {
  return useMutation({
    mutationFn: (payload: Parameters<typeof apiClient.runOpsWhatIf>[1]) =>
      apiClient.runOpsWhatIf(busId!, payload),
  });
}

export function useOpsModelReports() {
  return useQuery({
    queryKey: ['ops-model-reports'],
    queryFn: apiClient.getOpsModelReports,
  });
}

export function useGtfsSummary() {
  return useQuery({
    queryKey: ['gtfs-summary'],
    queryFn: apiClient.getGtfsSummary,
  });
}

export function useGtfsRoutes(search = '', limit = 400) {
  return useQuery({
    queryKey: ['gtfs-routes', search, limit],
    queryFn: () => apiClient.getGtfsRoutes(search, limit),
    staleTime: 120_000,
    placeholderData: (prev) => prev,
  });
}

export function useGtfsRouteDetail(routeId?: string | null, hour = 15, weekend = false) {
  return useQuery({
    queryKey: ['gtfs-route-detail', routeId, hour, weekend],
    queryFn: () => apiClient.getGtfsRouteDetail(routeId!, hour, weekend),
    enabled: Boolean(routeId),
    placeholderData: (prev) => prev,
  });
}

export function useBusSynced(busId?: string, hour = 15, weekend = false) {
  return useQuery({
    queryKey: ['bus-synced', busId, hour, weekend],
    queryFn: () => apiClient.getBusSynced(busId!, hour, weekend),
    enabled: Boolean(busId),
    placeholderData: (prev) => prev,
  });
}

export function useLivePassengers(params?: {
  hour?: number;
  minute?: number;
  weekend?: boolean;
}) {
  return useQuery({
    queryKey: ['live-passengers', params ?? 'now'],
    queryFn: () => apiClient.getLivePassengers(params),
    refetchInterval: 30_000,
    placeholderData: (prev) => prev,
  });
}
