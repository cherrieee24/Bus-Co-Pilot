import { useState } from 'react';
import { Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts';
import { useBusDetail, useFleetRisk } from '../api';
import { Card } from '../components/Card';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { RiskBadge } from '../components/RiskBadge';
import { Skeleton, SkeletonCard } from '../components/Skeleton';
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

const SPARK_COLORS: Record<RiskBand, string> = {
  High: '#ef4444',
  Medium: '#f59e0b',
  Low: '#10b981',
};

function BusSparklineCard({ item }: { item: FleetRiskItem }) {
  const detailQuery = useBusDetail(item.bus_id);
  const history = detailQuery.data?.risk_history ?? [];

  return (
    <Link
      to={`/buses/${encodeURIComponent(item.bus_id)}`}
      className="block focus:outline-none focus:ring-2 focus:ring-indigo-500 rounded-xl"
    >
      <Card className="p-4 hover:border-indigo-300 dark:hover:border-indigo-600 transition-colors h-full flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {item.bus_id}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Score {formatScore(item.risk_score)} · Δ {formatDelta(item.delta)}
            </div>
          </div>
          <RiskBadge band={item.risk_band} />
        </div>

        {item.route_short_name && (
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1.5 text-[11px]">
            <span className="font-bold text-emerald-800 dark:text-emerald-200">
              Route {item.route_short_name}
            </span>{' '}
            <span className="text-slate-700 dark:text-slate-300">
              {item.route_long_name}
            </span>
          </div>
        )}

        {(item.tyre_alert_level === 'critical' || item.tyre_alert_level === 'watch') && (
          <div
            className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold border ${
              item.tyre_alert_level === 'critical'
                ? 'bg-red-50 border-red-300 text-risk-high dark:bg-red-950/30 dark:border-red-800 dark:text-red-200'
                : 'bg-amber-50 border-amber-300 text-risk-medium dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200'
            }`}
          >
            Tyre {item.tyre_alert_level === 'critical' ? 'Critical' : 'Watch'}:{' '}
            {item.tyre_message || 'Low tyre pressure detected'}
          </div>
        )}

        <div
          className="h-14 w-full"
          role="img"
          aria-label={`Sparkline of risk score history for ${item.bus_id}`}
        >
          {detailQuery.isLoading ? (
            <Skeleton className="h-full w-full" />
          ) : history.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history}>
                <YAxis domain={[0, 100]} hide />
                <Line
                  type="monotone"
                  dataKey="risk_score"
                  stroke={SPARK_COLORS[item.risk_band]}
                  strokeWidth={1.8}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center text-xs text-slate-400">No history</div>
          )}
        </div>

        <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
          {item.top_reason_1}
        </p>
      </Card>
    </Link>
  );
}

export function BusesPage() {
  const { role } = useRole();
  const { selectedDay } = useSelectedDay();
  const [search, setSearch] = useState('');
  const isMechanic = role === 'mechanic';

  const riskQuery = useFleetRisk({
    day: selectedDay,
    search,
    sort: 'risk_score',
    order: 'desc',
  });

  if (riskQuery.isLoading || selectedDay === undefined) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <SkeletonCard key={i} />
        ))}
      </div>
    );
  }

  if (riskQuery.isError) {
    return (
      <ErrorState
        message={(riskQuery.error as Error).message}
        onRetry={() => void riskQuery.refetch()}
      />
    );
  }

  const rawItems = riskQuery.data?.items ?? [];
  const items = isMechanic ? rawItems.filter(needsMechanicAttention) : rawItems;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">
            {isMechanic ? 'Buses Needing Attention' : 'Fleet Buses'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isMechanic
              ? `Showing ${items.length} buses with engine risk or any tyre pressure alert (Day ${selectedDay}). Healthy buses are hidden.`
              : `Searchable grid of all ${items.length} scored buses with risk-history sparklines (Day ${selectedDay})`}
          </p>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bus ID..."
            aria-label="Search buses by ID"
            className="pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          title="No buses match your search"
          description="Try another bus ID or clear the search input."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map((item) => (
            <BusSparklineCard key={item.bus_id} item={item} />
          ))}
        </div>
      )}
    </div>
  );
}
