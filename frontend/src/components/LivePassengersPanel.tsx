import { useEffect, useState } from 'react';
import { AlertTriangle, Database, Search, Users } from 'lucide-react';
import { useGtfsRoutes, useGtfsSummary, useLivePassengers } from '../api';
import { useLanguage } from '../context/LanguageContext';
import { PLAIN } from '../i18n/plain';
import { Card } from './Card';
import type { CrowdingBand } from '../types';

const CROWDING_STYLES: Record<CrowdingBand, string> = {
  'Seats available':
    'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200 border-emerald-300 dark:border-emerald-700',
  Busy: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200 border-amber-300 dark:border-amber-700',
  Full: 'bg-orange-100 text-orange-800 dark:bg-orange-900/40 dark:text-orange-200 border-orange-300 dark:border-orange-700',
  Overcrowded:
    'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200 border-red-300 dark:border-red-700',
};

export function LivePassengersPanel({
  onSelectGtfsRoute,
}: {
  onSelectGtfsRoute?: (routeId: string) => void;
}) {
  const { lang } = useLanguage();
  const p = PLAIN[lang];
  const [simHour, setSimHour] = useState<number>(15);
  const [debouncedHour, setDebouncedHour] = useState<number>(15);
  const [weekend, setWeekend] = useState<boolean>(false);
  const [gtfsSearch, setGtfsSearch] = useState<string>('');

  // Debounce slider so dragging stays instant with zero API thrashing
  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedHour(simHour), 120);
    return () => window.clearTimeout(id);
  }, [simHour]);

  const liveQuery = useLivePassengers({ hour: debouncedHour, minute: 0, weekend });
  const summaryQuery = useGtfsSummary();
  const routesQuery = useGtfsRoutes(gtfsSearch, 400);

  const live = liveQuery.data;
  const summary = summaryQuery.data;
  const gtfsRoutes = routesQuery.data;

  const translateCrowding = (band: CrowdingBand) => {
    if (band === 'Seats available') return p.seatsAvailable;
    if (band === 'Busy') return p.busy;
    if (band === 'Full') return p.full;
    return p.overcrowded;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Live Anonymous Passenger Counts */}
      <Card className="lg:col-span-6 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" aria-hidden="true" />
            <div>
              <h2 className="text-base font-bold">{p.livePassengersTitle}</h2>
              <p className="text-xs text-slate-500">{p.livePassengersSubtitle}</p>
            </div>
          </div>
          {live && (
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
              {live.period}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex-1 min-w-[180px] space-y-1">
            <div className="flex justify-between">
              <span className="font-semibold">{p.timeOfDay}</span>
              <span className="font-bold tabular-nums">{String(simHour).padStart(2, '0')}:00</span>
            </div>
            <input
              type="range"
              min={5}
              max={23}
              value={simHour}
              onChange={(e) => setSimHour(Number(e.target.value))}
              className="w-full accent-primary"
            />
          </label>
          <div
            role="group"
            aria-label="Day type"
            className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden"
          >
            <button
              type="button"
              aria-pressed={!weekend}
              onClick={() => setWeekend(false)}
              className={`px-3 py-1.5 font-semibold ${!weekend ? 'bg-primary text-white' : ''}`}
            >
              {p.weekday}
            </button>
            <button
              type="button"
              aria-pressed={weekend}
              onClick={() => setWeekend(true)}
              className={`px-3 py-1.5 font-semibold ${weekend ? 'bg-primary text-white' : ''}`}
            >
              {p.weekend}
            </button>
          </div>
        </div>

        {live && live.overcrowded_routes.length > 0 && (
          <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 p-3 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-risk-high shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>High demand:</strong> Route(s){' '}
              <strong>{live.overcrowded_routes.join(', ')}</strong> are busy/overcrowded at{' '}
              {String(debouncedHour).padStart(2, '0')}:00. Consider adding trips during this window.
            </span>
          </div>
        )}

        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
          {(live?.route_summary ?? []).map((r) => (
            <div
              key={r.route_id}
              className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-bold">
                  Route {r.route_id}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ({r.active_buses} buses · avg {r.avg_occupancy.toFixed(0)} onboard)
                  </span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${CROWDING_STYLES[r.crowding]}`}
                >
                  {translateCrowding(r.crowding)} ({r.avg_load_pct.toFixed(0)}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    r.avg_load_pct > 105
                      ? 'bg-risk-high'
                      : r.avg_load_pct >= 90
                      ? 'bg-orange-500'
                      : r.avg_load_pct >= 60
                      ? 'bg-amber-500'
                      : 'bg-emerald-600'
                  }`}
                  style={{ width: `${Math.min(100, r.avg_load_pct)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Vijayawada GTFS Network Explorer */}
      <Card className="lg:col-span-6 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-5 h-5 text-emerald-600" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold">{p.gtfsNetworkTitle}</h2>
            <p className="text-xs text-slate-500">{summary?.source_label ?? 'Loading feed…'}</p>
          </div>
        </div>

        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2.5">
              <div className="text-slate-500">{p.navRoutes}</div>
              <div className="text-lg font-bold tabular-nums">{summary.routes_count}</div>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2.5">
              <div className="text-slate-500">Stops</div>
              <div className="text-lg font-bold tabular-nums">{summary.stops_count}</div>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2.5">
              <div className="text-slate-500">Trips</div>
              <div className="text-lg font-bold tabular-nums">{summary.trips_count}</div>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2.5">
              <div className="text-slate-500">Shape pts</div>
              <div className="text-lg font-bold tabular-nums">{summary.shapes_points}</div>
            </div>
          </div>
        )}

        <label className="relative block">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
          <input
            type="text"
            value={gtfsSearch}
            onChange={(e) => setGtfsSearch(e.target.value)}
            placeholder="Search Vijayawada routes (e.g. 301, Amaravati, 5G, Guntur)…"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-bg dark:bg-slate-900 text-xs"
          />
        </label>

        <div className="max-h-60 overflow-y-auto space-y-1 text-xs pr-1">
          {(gtfsRoutes?.items ?? []).map((rt) => (
            <button
              key={rt.route_id}
              type="button"
              onClick={() => onSelectGtfsRoute?.(rt.route_id)}
              className="w-full text-left flex items-center justify-between gap-2 px-2.5 py-2 rounded border border-slate-200 dark:border-slate-800 hover:border-primary hover:bg-primary-tint/40 dark:hover:bg-slate-800 transition-colors"
            >
              <div className="min-w-0 truncate">
                <span className="font-bold text-primary dark:text-indigo-300">
                  {rt.route_short_name}
                </span>{' '}
                <span className="text-slate-700 dark:text-slate-300">{rt.route_long_name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                {rt.assigned_bus_count ? (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200 text-[10px] font-bold">
                    {rt.assigned_bus_count} bus{rt.assigned_bus_count > 1 ? 'es' : ''}
                  </span>
                ) : null}
                <span className="text-slate-500">{rt.trips_count} trips</span>
              </div>
            </button>
          ))}
        </div>

        {summary && (
          <p className="text-[11px] text-slate-500 leading-relaxed">
            <strong>Ridership weights:</strong> {summary.demand_weight_source}
          </p>
        )}
      </Card>
    </div>
  );
}
