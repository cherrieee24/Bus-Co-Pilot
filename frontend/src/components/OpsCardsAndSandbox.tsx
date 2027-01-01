import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Droplet,
  Fuel,
  MapPin,
  Route as RouteIcon,
  Sliders,
  Users,
  Wrench,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  useBusOil,
  useBusOps,
  useBusSynced,
  useFleetOpsSummary,
  useLogOilChange,
  useOpsWhatIf,
} from '../api';
import { Card } from './Card';

/**
 * Plain-word Duty, Diesel, and Engine Oil cards for BusDetailPage.
 * Graphs stay under Technical details only.
 */
export function BusOpsCards({ busId }: { busId: string }) {
  const opsQuery = useBusOps(busId);
  const oilQuery = useBusOil(busId);
  const logOil = useLogOilChange(busId);
  const [logMsg, setLogMsg] = useState('');

  if (opsQuery.isLoading || oilQuery.isLoading) {
    return null;
  }

  const ops = opsQuery.data;
  const oil = oilQuery.data;
  if (!ops && !oil) return null;

  const handleLogOilChange = async () => {
    setLogMsg('');
    const day = oil?.as_of_day ?? ops?.day ?? 364;
    try {
      await logOil.mutateAsync({
        day,
        officer_code: 'MF-01',
        note: 'Logged from Bus Co-Pilot detail page',
      });
      setLogMsg(`Logged engine oil change on day ${day}.`);
    } catch (err) {
      setLogMsg(err instanceof Error ? err.message : 'Could not log oil change.');
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 no-print">
      {/* Today's duty */}
      {ops && (
        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            <RouteIcon className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>Today&apos;s duty</span>
          </div>
          <div className="text-base font-bold text-primary dark:text-slate-100">
            {ops.duty.route_id} — {ops.duty.route_name}
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <dt className="text-slate-500">Planned km</dt>
              <dd className="font-bold tabular-nums">{ops.duty.planned_km.toFixed(1)} km</dd>
            </div>
            <div>
              <dt className="text-slate-500">Round trips</dt>
              <dd className="font-bold tabular-nums">{ops.duty.round_trips.toFixed(1)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Running hours</dt>
              <dd className="font-semibold tabular-nums">{ops.duty.running_hours.toFixed(1)} h</dd>
            </div>
            <div>
              <dt className="text-slate-500">Status</dt>
              <dd className="font-semibold capitalize">{ops.duty.status.replace('_', ' ')}</dd>
            </div>
            {ops.duty.trip_timings.length > 0 && (
              <div className="col-span-2">
                <dt className="text-slate-500">
                  Trip timings (day {ops.duty.trips_day ?? ops.day})
                </dt>
                <dd className="font-semibold tabular-nums">
                  {ops.duty.trip_timings.slice(0, 8).join(', ')}
                  {ops.duty.trip_timings.length > 8
                    ? ` +${ops.duty.trip_timings.length - 8} more`
                    : ''}
                </dd>
              </div>
            )}
          </dl>
          <p className="text-[11px] text-slate-500">Synthetic data.</p>
        </Card>
      )}

      {/* Diesel */}
      {ops && (
        <Card className="p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              <Fuel className="w-4 h-4 text-amber-600" aria-hidden="true" />
              <span>Diesel</span>
            </div>
            {ops.diesel.fuel_anomaly && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200 text-[10px] font-bold">
                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                Fuel use anomaly
              </span>
            )}
          </div>
          <div className="text-base font-bold text-primary dark:text-slate-100 tabular-nums">
            Tomorrow: {ops.diesel.p50_litres.toFixed(0)} L{' '}
            <span className="text-xs font-normal text-slate-500">
              (range {ops.diesel.p10_litres.toFixed(0)}–{ops.diesel.p90_litres.toFixed(0)} L)
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <dt className="text-slate-500">Tank capacity</dt>
              <dd className="font-bold tabular-nums">{ops.diesel.tank_capacity_l.toFixed(0)} L</dd>
            </div>
            <div>
              <dt className="text-slate-500">Projected tank end</dt>
              <dd className="font-bold tabular-nums">
                {ops.diesel.projected_tank_end_l.toFixed(0)} L
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-slate-500">Refuel needed by</dt>
              <dd className="font-semibold">Day {ops.diesel.refuel_needed_by_day}</dd>
            </div>
          </dl>
          <p className="text-[11px] text-slate-500">
            Synthetic data. Tank capacity placeholder — confirm with APSRTC.
          </p>
        </Card>
      )}

      {/* Engine oil */}
      {oil && (
        <Card className="p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            <Droplet className="w-4 h-4 text-sky-600" aria-hidden="true" />
            <span>Engine oil</span>
          </div>
          <div className="text-base font-bold text-primary dark:text-slate-100">
            Last changed {oil.last_changed_days_ago} days ago
          </div>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <dt className="text-slate-500">Recommended</dt>
              <dd className="font-bold">Day {oil.recommended_change_day}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Latest safe</dt>
              <dd className="font-bold text-risk-medium">Day {oil.latest_safe_day}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-slate-500">Remaining km (median)</dt>
              <dd className="font-semibold tabular-nums">
                {oil.remaining_km_p50.toFixed(0)} km (OEM limit: {oil.oem_remaining_km.toFixed(0)}{' '}
                km)
              </dd>
            </div>
          </dl>
          <p className="text-xs text-slate-600 dark:text-slate-400">{oil.reason}</p>
          <div className="pt-1 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={logOil.isPending}
              onClick={() => void handleLogOilChange()}
              className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
            >
              Log oil change
            </button>
            {logMsg && <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">{logMsg}</span>}
          </div>
        </Card>
      )}
    </div>
  );
}

/**
 * In-memory Fuel & Oil scenario sandbox (never saves anything).
 */
export function OpsWhatIfSandbox({ busId }: { busId: string }) {
  const opsQuery = useBusOps(busId);
  const oilQuery = useBusOil(busId);
  const sim = useOpsWhatIf(busId);

  const [plannedKm, setPlannedKm] = useState(200);
  const [tankLevel, setTankLevel] = useState(250);
  const [oilDaysAgo, setOilDaysAgo] = useState(20);

  useEffect(() => {
    if (opsQuery.data) {
      setPlannedKm(Math.round(opsQuery.data.duty.planned_km));
      setTankLevel(Math.round(opsQuery.data.diesel.current_tank_level_l));
    }
  }, [opsQuery.data]);

  useEffect(() => {
    if (oilQuery.data) {
      setOilDaysAgo(oilQuery.data.last_changed_days_ago);
    }
  }, [oilQuery.data]);

  const maxTank = Math.round(opsQuery.data?.diesel.tank_capacity_l ?? 400);

  return (
    <Card className="p-5 space-y-4 no-print">
      <div className="flex items-center gap-2">
        <Sliders className="w-4 h-4 text-primary" aria-hidden="true" />
        <h2 className="text-base font-bold">Fuel &amp; Oil What-If Sandbox</h2>
      </div>
      <p className="text-xs text-slate-600 dark:text-slate-400">
        Try different values for tomorrow&apos;s plan. Nothing is saved to disk or the database.
        Synthetic data.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <label className="block space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="font-semibold">Planned km tomorrow</span>
            <span className="font-bold tabular-nums">{plannedKm} km</span>
          </div>
          <input
            type="range"
            min={20}
            max={600}
            step={10}
            value={plannedKm}
            onChange={(e) => setPlannedKm(Number(e.target.value))}
            className="w-full accent-primary"
          />
        </label>

        <label className="block space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="font-semibold">Tank level</span>
            <span className="font-bold tabular-nums">
              {tankLevel} / {maxTank} L
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={maxTank}
            step={5}
            value={tankLevel}
            onChange={(e) => setTankLevel(Number(e.target.value))}
            className="w-full accent-primary"
          />
        </label>

        <label className="block space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="font-semibold">Oil changed days ago</span>
            <span className="font-bold tabular-nums">{oilDaysAgo} days</span>
          </div>
          <input
            type="range"
            min={0}
            max={90}
            step={1}
            value={oilDaysAgo}
            onChange={(e) => setOilDaysAgo(Number(e.target.value))}
            className="w-full accent-primary"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={sim.isPending}
        onClick={() =>
          sim.mutate({
            planned_km_tomorrow: plannedKm,
            tank_level_l: tankLevel,
            oil_changed_days_ago: oilDaysAgo,
          })
        }
        className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-bold hover:opacity-90 disabled:opacity-50"
      >
        {sim.isPending ? 'Computing…' : 'Preview fuel & oil forecast'}
      </button>

      {sim.data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 space-y-1">
            <div className="font-bold">Simulated Diesel Forecast</div>
            <div>
              Litres tomorrow: <strong>{sim.data.p50_litres.toFixed(0)} L</strong> (range{' '}
              {sim.data.p10_litres.toFixed(0)}–{sim.data.p90_litres.toFixed(0)} L)
            </div>
            <div>
              Projected tank end: <strong>{sim.data.projected_tank_end_l.toFixed(0)} L</strong> ·
              Refuel by <strong>Day {sim.data.refuel_needed_by_day}</strong>
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 space-y-1">
            <div className="font-bold">Simulated Engine-Oil Forecast</div>
            <div>
              Remaining km: <strong>{sim.data.remaining_km_p50.toFixed(0)} km</strong> (p10:{' '}
              {sim.data.remaining_km_p10.toFixed(0)} km)
            </div>
            <div>
              Recommended: <strong>Day {sim.data.recommended_change_day}</strong> · Latest safe:{' '}
              <strong>Day {sim.data.latest_safe_day}</strong> (OEM cap Day {sim.data.oem_cap_day})
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

/**
 * Refuel today & Oil change due soon lists for Mechanic and Manager fleet pages.
 */
export function FleetOpsWatchlists() {
  const opsQuery = useFleetOpsSummary();
  const data = opsQuery.data;
  if (!data) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Card className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Fuel className="w-4 h-4 text-amber-600" aria-hidden="true" />
          <h2 className="text-sm font-bold">Refuel today ({data.refuel_today.length})</h2>
        </div>
        {data.refuel_today.length === 0 ? (
          <p className="text-xs text-slate-500">No buses urgently need refuelling.</p>
        ) : (
          <ul className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
            {data.refuel_today.map((b) => (
              <li
                key={b.bus_id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-800"
              >
                <Link
                  to={`/buses/${encodeURIComponent(b.bus_id)}`}
                  className="font-bold text-primary dark:text-indigo-300 hover:underline"
                >
                  {b.bus_id}
                </Link>
                <span className="text-slate-600 dark:text-slate-400">{b.route_id}</span>
                <span className="text-right text-slate-700 dark:text-slate-300">{b.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Oil change due soon */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Wrench className="w-4 h-4 text-sky-600" aria-hidden="true" />
          <h2 className="text-sm font-bold">
            Oil change due soon ({data.oil_due_soon.length})
          </h2>
        </div>
        {data.oil_due_soon.length === 0 ? (
          <p className="text-xs text-slate-500">No buses due for oil change soon.</p>
        ) : (
          <ul className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
            {data.oil_due_soon.map((b) => (
              <li
                key={b.bus_id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-800"
              >
                <Link
                  to={`/buses/${encodeURIComponent(b.bus_id)}`}
                  className="font-bold text-primary dark:text-indigo-300 hover:underline"
                >
                  {b.bus_id}
                </Link>
                <span className="text-slate-600 dark:text-slate-400">{b.route_id}</span>
                <span className="text-right text-slate-700 dark:text-slate-300">{b.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

/**
 * Unified GTFS route, stops, trips, live passenger load & ML traffic-aware timing card
 * synced directly with the Routes module (e.g. BUS-032 -> 301 Amaravati to Vijayawada).
 */
export function BusSyncedRouteCard({ busId }: { busId: string }) {
  const [depHour, setDepHour] = useState(15);
  const [weekend, setWeekend] = useState(false);
  const syncedQuery = useBusSynced(busId, depHour, weekend);
  const s = syncedQuery.data;
  if (!s) return null;

  return (
    <Card className="p-5 space-y-4 no-print">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
            <MapPin className="w-4 h-4" aria-hidden="true" />
            <span>Synced GTFS Route &amp; Traffic Timing</span>
          </div>
          <h2 className="text-lg font-bold text-primary dark:text-slate-100">
            Route {s.gtfs_short_name} — {s.gtfs_long_name}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {s.all_stops_count} stops · {s.bus_daily_trips} trips/day for {s.bus_id} ·{' '}
            {s.route_total_trips} scheduled GTFS trips · {s.length_km.toFixed(1)} km one-way ·
            First departure {s.first_departure_time}
          </p>
        </div>

        <Link
          to={`/routes?gtfs=${encodeURIComponent(s.gtfs_route_id)}`}
          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:opacity-90 shrink-0"
        >
          View on Routes map
        </Link>
      </div>

      {/* Afternoon 3 PM vs Evening 5-8 PM Rush Comparison */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-3">
          <div className="font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            Afternoon 3:00 PM
          </div>
          <div className="text-xl font-bold tabular-nums mt-1">
            {s.compare_3pm.predicted_duration_min} min
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400">
            {s.compare_3pm.avg_speed_kmph} km/h · {s.compare_3pm.traffic_level}
          </div>
        </div>

        <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 p-3">
          <div className="font-semibold text-red-800 dark:text-red-200 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            Evening Rush 6:00 PM
          </div>
          <div className="text-xl font-bold tabular-nums mt-1">
            {s.compare_6pm.predicted_duration_min} min
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400">
            {s.compare_6pm.avg_speed_kmph} km/h · +{s.compare_6pm.traffic_delay_min} min delay
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3">
          <div className="font-semibold flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            Live Passengers ({String(depHour).padStart(2, '0')}:00)
          </div>
          <div className="text-xl font-bold tabular-nums mt-1">
            {s.live_passengers.peak_occupancy} / {s.seats}
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-400">
            {s.live_passengers.crowding} ({s.live_passengers.peak_load_pct.toFixed(0)}%)
          </div>
        </div>
      </div>

      {/* Interactive departure-hour selector */}
      <div className="flex flex-wrap items-center gap-4 text-xs">
        <label className="flex-1 min-w-[200px] space-y-1">
          <div className="flex justify-between">
            <span className="font-semibold">Check trip time at departure hour</span>
            <span className="font-bold tabular-nums">
              {String(depHour).padStart(2, '0')}:00 → {s.traffic.predicted_duration_min} min (
              {s.traffic.traffic_level})
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={23}
            value={depHour}
            onChange={(e) => setDepHour(Number(e.target.value))}
            className="w-full accent-primary"
          />
        </label>
        <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden">
          <button
            type="button"
            onClick={() => setWeekend(false)}
            className={`px-3 py-1.5 font-semibold ${!weekend ? 'bg-primary text-white' : ''}`}
          >
            Weekday
          </button>
          <button
            type="button"
            onClick={() => setWeekend(true)}
            className={`px-3 py-1.5 font-semibold ${weekend ? 'bg-primary text-white' : ''}`}
          >
            Weekend
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-400">{s.traffic.reason}</p>

      {/* Stops preview */}
      {s.stops_preview.length > 0 && (
        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase text-slate-500">
            Key Stops ({s.all_stops_count} total)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {s.stops_preview.map((st, idx) => (
              <span
                key={`${st.stop_id}-${idx}`}
                className="px-2 py-0.5 rounded-full text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
              >
                {st.stop_name}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
