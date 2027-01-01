import { useState, type KeyboardEvent } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Download,
  Minus,
  Search,
  TrendingUp,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { apiClient, useFleetRisk, useFleetSummary } from '../api';
import { Card } from '../components/Card';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { FleetOpsWatchlists } from '../components/OpsCardsAndSandbox';
import { RiskBadge } from '../components/RiskBadge';
import { Skeleton, SkeletonCard } from '../components/Skeleton';
import { StatCard } from '../components/StatCard';
import { useSelectedDay } from '../context/DayContext';
import { useRole } from '../context/RoleContext';
import { formatDelta, formatScore } from '../lib/format';
import type { FleetRiskItem, RiskBand } from '../types';

function needsMechanicAttention(item: FleetRiskItem): boolean {
  return (
    item.risk_band === 'High' ||
    item.risk_band === 'Medium' ||
    item.tyre_alert_level === 'critical' ||
    item.tyre_alert_level === 'watch'
  );
}

type SortField = 'bus_id' | 'risk_score' | 'risk_band' | 'delta';
type BandFilter = 'All' | RiskBand;

const BAND_COLORS: Record<RiskBand, string> = {
  High: '#B91C1C',
  Medium: '#B45309',
  Low: '#15803D',
};

const BAND_FILTER_LABELS: Record<BandFilter, string> = {
  All: 'All',
  High: 'Needs attention today',
  Medium: 'Keep an eye on it',
  Low: 'Good',
};

function TrendIndicator({ delta }: { delta: number | null }) {
  if (delta === null || Number.isNaN(delta)) {
    return <span className="text-xs text-slate-400">—</span>;
  }
  if (delta > 0) {
    return (
      <span className="inline-flex items-center justify-end gap-0.5 text-xs font-semibold text-risk-high tabular-nums">
        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{formatDelta(delta)}</span>
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="inline-flex items-center justify-end gap-0.5 text-xs font-semibold text-risk-low tabular-nums">
        <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{formatDelta(delta)}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-end gap-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
      <span>0.0</span>
    </span>
  );
}

export function OverviewPage() {
  const navigate = useNavigate();
  const { role } = useRole();
  const { selectedDay } = useSelectedDay();
  const isMechanic = role === 'mechanic';
  const [bandFilter, setBandFilter] = useState<BandFilter>('All');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('risk_score');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const summaryQuery = useFleetSummary(selectedDay);
  const riskQuery = useFleetRisk({
    day: selectedDay,
    band: bandFilter === 'All' ? undefined : bandFilter,
    search,
    sort: sortField,
    order: sortOrder,
  });

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder(field === 'bus_id' ? 'asc' : 'desc');
    }
  };

  const openBus = (busId: string) => {
    navigate(`/buses/${encodeURIComponent(busId)}`);
  };

  const onRowKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, busId: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openBus(busId);
    }
  };

  if (summaryQuery.isLoading || selectedDay === undefined) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
        <Card className="p-5 space-y-3">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      </div>
    );
  }

  if (summaryQuery.isError) {
    return (
      <ErrorState
        message={(summaryQuery.error as Error).message}
        onRetry={() => void summaryQuery.refetch()}
      />
    );
  }

  const summary = summaryQuery.data;
  if (!summary) {
    return <EmptyState title="No fleet summary available" />;
  }

  const donutData: { name: RiskBand; value: number }[] = [
    { name: 'High', value: summary.band_counts.High },
    { name: 'Medium', value: summary.band_counts.Medium },
    { name: 'Low', value: summary.band_counts.Low },
  ];

  const rawRows = riskQuery.data?.items ?? [];
  const rows = isMechanic ? rawRows.filter(needsMechanicAttention) : rawRows;
  const exportUrl = apiClient.getFleetExportUrl(
    selectedDay,
    bandFilter === 'All' ? undefined : bandFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Fleet Health Overview</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Selected day:{' '}
            <span className="font-semibold text-body dark:text-slate-100 tabular-nums">
              Day {summary.day}
            </span>{' '}
            · <span className="tabular-nums">{summary.total_buses}</span> buses scored
          </p>
        </div>

        <a
          href={exportUrl}
          download
          className="inline-flex items-center justify-center gap-1.5 min-h-[48px] px-4 py-2 rounded-lg bg-primary text-white text-sm font-semibold hover:opacity-90 transition-opacity shrink-0"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Download bus list (CSV spreadsheet)
        </a>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
        <StatCard
          label="Needs attention today"
          value={summary.band_counts.High}
          accent="red"
          icon={<AlertTriangle className="w-4 h-4" aria-hidden="true" />}
        />
        <StatCard
          label="Keep an eye on it"
          value={summary.band_counts.Medium}
          accent="amber"
          icon={<AlertCircle className="w-4 h-4" aria-hidden="true" />}
        />
        <StatCard
          label="Good"
          value={summary.band_counts.Low}
          accent="green"
          icon={<CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
        />
        <StatCard
          label="Average breakdown chance"
          value={formatScore(summary.mean_risk)}
          subtitle="0–100 scale"
          accent="indigo"
          icon={<Activity className="w-4 h-4" aria-hidden="true" />}
        />
        <StatCard
          label="Biggest Riser"
          value={summary.top_mover ? summary.top_mover.bus_id : '—'}
          subtitle={
            summary.top_mover
              ? `${formatDelta(summary.top_mover.delta)} vs Day ${summary.day - 1}`
              : 'No previous day'
          }
          accent={summary.top_mover && summary.top_mover.delta > 0 ? 'red' : 'slate'}
          icon={<TrendingUp className="w-4 h-4" aria-hidden="true" />}
        />
      </div>

      {/* Full-width Priority Docking Queue (no horizontal scrollbar!) */}
      <Card className="w-full overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-bold">
                  {isMechanic
                    ? `Buses needing your attention (${rows.length})`
                    : 'Buses to check today'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {isMechanic
                    ? 'Showing only High/Medium risk buses and any bus with a tyre pressure alert (even small watch alerts). Healthy buses are hidden.'
                    : "Click any row (or press Enter) to see this bus's usual level and job card"}
                </p>
              </div>
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search bus ID..."
                  aria-label="Search buses by ID"
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-bg dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by band">
              {(['All', 'High', 'Medium', 'Low'] as BandFilter[]).map((band) => (
                <button
                  key={band}
                  type="button"
                  onClick={() => setBandFilter(band)}
                  aria-pressed={bandFilter === band}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                    bandFilter === band
                      ? 'bg-primary text-white border-primary'
                      : 'bg-bg dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-primary-tint dark:hover:bg-slate-700'
                  }`}
                >
                  {BAND_FILTER_LABELS[band]}
                </button>
              ))}
            </div>
          </div>

          {riskQuery.isLoading ? (
            <div className="p-4 space-y-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : riskQuery.isError ? (
            <div className="p-4">
              <ErrorState
                message={(riskQuery.error as Error).message}
                onRetry={() => void riskQuery.refetch()}
              />
            </div>
          ) : rows.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="No matching buses"
                description="Try clearing the search query or selecting a different band."
              />
            </div>
          ) : (
            <div>
              <table className="w-full table-fixed divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-[11px] font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wide">
                  <tr>
                    <th className="w-10 px-2.5 py-2.5 text-center">#</th>
                    <th className="w-[21%] px-3 py-2.5 text-left">
                      <button
                        type="button"
                        onClick={() => handleSort('bus_id')}
                        className="inline-flex items-center gap-1"
                      >
                        Bus &amp; Route <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="w-[10%] px-2.5 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('risk_score')}
                        className="inline-flex items-center gap-1"
                      >
                        Chance <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="w-[11%] px-2.5 py-2.5 text-left">
                      <button
                        type="button"
                        onClick={() => handleSort('risk_band')}
                        className="inline-flex items-center gap-1"
                      >
                        Status <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="w-[8%] px-2.5 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('delta')}
                        className="inline-flex items-center gap-1"
                      >
                        Change <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </th>
                    <th className="w-[9%] px-2.5 py-2.5 text-left">Tyre</th>
                    <th className="px-3 py-2.5 text-left">Why this bus is flagged</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rows.map((row, idx) => (
                    <tr
                      key={row.bus_id}
                      tabIndex={0}
                      role="button"
                      aria-label={`Open job card for ${row.bus_id}, score ${formatScore(row.risk_score)}, ${row.risk_band}`}
                      onClick={() => openBus(row.bus_id)}
                      onKeyDown={(e) => onRowKeyDown(e, row.bus_id)}
                      className="cursor-pointer hover:bg-primary-tint/70 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <td className="px-2.5 py-3 text-center text-xs font-medium text-slate-500 tabular-nums align-top">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-3 text-left font-semibold text-primary dark:text-indigo-300 align-top">
                        <div className="flex flex-col gap-0.5 min-w-0">
                          <span className="truncate">{row.bus_id}</span>
                          {row.route_short_name && (
                            <span
                              title={row.route_long_name}
                              className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 leading-snug"
                            >
                              {row.route_short_name} · {row.route_long_name}
                            </span>
                          )}
                          {row.verification_status === 'pending_horizon' && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 w-fit mt-0.5">
                              <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                              pending verification
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 py-3 text-right font-bold tabular-nums whitespace-nowrap align-top">
                        {formatScore(row.risk_score)}
                      </td>
                      <td className="px-2.5 py-3 text-left align-top">
                        <RiskBadge band={row.risk_band} />
                      </td>
                      <td className="px-2.5 py-3 text-right tabular-nums whitespace-nowrap align-top">
                        <TrendIndicator delta={row.delta} />
                      </td>
                      <td className="px-2.5 py-3 text-left whitespace-nowrap align-top">
                        {row.tyre_alert_level === 'critical' ? (
                          <span
                            title={row.tyre_message}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border-2 border-solid border-risk-high bg-red-50 text-risk-high dark:bg-red-500/20 dark:text-red-200"
                          >
                            <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Critical</span>
                          </span>
                        ) : row.tyre_alert_level === 'watch' ? (
                          <span
                            title={row.tyre_message}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border-2 border-dashed border-risk-medium bg-amber-50 text-risk-medium dark:bg-amber-500/15 dark:text-amber-300"
                          >
                            <AlertCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Watch</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border border-solid border-risk-low bg-emerald-50 text-risk-low dark:bg-emerald-500/15 dark:text-emerald-300">
                            <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>OK</span>
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-left align-top">
                        <div className="flex flex-wrap gap-1.5">
                          {[row.top_reason_1, row.top_reason_2, row.top_reason_3].map(
                            (reason, rIdx) => (
                              <span
                                key={rIdx}
                                className="inline-block px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] text-slate-800 dark:text-slate-200 leading-snug"
                              >
                                {reason}
                              </span>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

      {/* Bottom Balanced Row: Risk Distribution Donut + Refuel & Oil Watchlists */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <Card className="p-4 flex flex-col">
          <h2 className="text-sm font-bold mb-1">Fleet Risk Distribution</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">
            Day {summary.day} breakdown by queue band
          </p>
          <div
            className="h-56 w-full"
            role="img"
            aria-label={`Donut chart of risk distribution: ${summary.band_counts.High} Priority Docking, ${summary.band_counts.Medium} Schedule-II Watchlist, ${summary.band_counts.Low} Routine`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={donutData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={80}
                  paddingAngle={2}
                >
                  {donutData.map((entry) => (
                    <Cell key={entry.name} fill={BAND_COLORS[entry.name]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
            {donutData.map((entry) => (
              <div key={entry.name} className="flex items-center justify-between text-xs gap-2">
                <RiskBadge band={entry.name} />
                <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                  {entry.value} (
                  {summary.total_buses > 0
                    ? `${((100 * entry.value) / summary.total_buses).toFixed(0)}%`
                    : '0%'}
                  )
                </span>
              </div>
            ))}
          </div>
        </Card>

        <div className="lg:col-span-2">
          <FleetOpsWatchlists />
        </div>
      </div>
    </div>
  );
}
