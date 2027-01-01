import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Printer,
  ShieldAlert,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  useBusDetail,
  useBusJobCard,
  useBusSensors,
  useBusTyreHistory,
  useBusTyres,
  useCreateFeedback,
} from '../api';
import { BusTopView } from '../components/BusTopView';
import { Card } from '../components/Card';
import { EmptyState } from '../components/EmptyState';
import { ErrorState } from '../components/ErrorState';
import { RiskBadge } from '../components/RiskBadge';
import { RiskGauge } from '../components/RiskGauge';
import { Skeleton, SkeletonCard } from '../components/Skeleton';
import {
  BusOpsCards,
  BusSyncedRouteCard,
  OpsWhatIfSandbox,
} from '../components/OpsCardsAndSandbox';
import { TyreAndSandboxSection } from '../components/TyreAndSandboxSection';
import { useSelectedDay } from '../context/DayContext';
import { mapReasonToZone } from '../lib/componentMap';
import {
  formatScore,
  formatSensorLabel,
  formatSensorUnit,
  formatTimestamp,
} from '../lib/format';
import type {
  FeedbackDecision,
  InspectionOutcome,
  OfficerRole,
  RiskBand,
  SensorSeries,
} from '../types';

const DECISION_OPTIONS: { value: FeedbackDecision; label: string }[] = [
  { value: 'schedule_docking', label: 'Send for repair today' },
  { value: 'monitor_next_schedule', label: 'Check at next service' },
  { value: 'hold_off_road', label: 'Keep off the road' },
  { value: 'dismiss_false_alert', label: 'No problem found' },
];

const DECISION_LABELS: Record<string, string> = {
  schedule_docking: 'Send for repair today',
  monitor_next_schedule: 'Check at next service',
  hold_off_road: 'Keep off the road',
  dismiss_false_alert: 'No problem found',
  confirmed: 'Send for repair today',
  dismissed: 'No problem found',
};

const BAND_HEADLINE: Record<
  RiskBand,
  { word: string; action: string; cls: string; Icon: typeof CheckCircle2; short: string }
> = {
  High: {
    word: 'Needs attention today',
    action: 'Hold this bus for workshop inspection today before sending it on route.',
    cls: 'border-2 border-solid border-risk-high bg-red-50 text-risk-high dark:bg-red-500/15 dark:text-red-200',
    Icon: ShieldAlert,
    short: 'Check',
  },
  Medium: {
    word: 'Keep an eye on it',
    action: 'Bus can run today, but check the flagged part at the next scheduled service.',
    cls: 'border-2 border-dashed border-risk-medium bg-amber-50 text-risk-medium dark:bg-amber-500/15 dark:text-amber-200',
    Icon: AlertTriangle,
    short: 'Watch',
  },
  Low: {
    word: 'Good',
    action: 'No urgent problem seen. Continue normal service schedule.',
    cls: 'border border-solid border-risk-low bg-emerald-50 text-risk-low dark:bg-emerald-500/15 dark:text-emerald-200',
    Icon: CheckCircle2,
    short: 'Good',
  },
};

function sensorDiffSentence(series: SensorSeries): string {
  const pt = series.points[series.points.length - 1];
  if (!pt) return 'No reading available.';
  const label = formatSensorLabel(series.sensor);
  const unit = formatSensorUnit(series.sensor);
  const diff = pt.value - pt.baseline_mean;
  const absDiff = Math.abs(diff);

  if (series.sensor === 'coolant_temp_c') {
    if (absDiff < 0.5) return `${label} is right around usual (${pt.value.toFixed(1)}${unit}).`;
    return `${label} is ${absDiff.toFixed(1)}${unit} ${diff > 0 ? 'hotter' : 'cooler'} than usual.`;
  }
  if (series.sensor === 'fault_codes') {
    return diff > 0.2
      ? `Fault codes are ${absDiff.toFixed(1)} higher than usual.`
      : `Fault codes are at this bus's usual level (${pt.value.toFixed(0)}).`;
  }
  if (absDiff < 0.05 * Math.max(1, Math.abs(pt.baseline_mean))) {
    return `${label} is at this bus's usual level (${pt.value.toFixed(1)}${unit}).`;
  }
  return `${label} is ${absDiff.toFixed(1)}${unit} ${diff > 0 ? 'higher' : 'lower'} than usual.`;
}

function SensorMeter({ series }: { series: SensorSeries }) {
  const pt = series.points[series.points.length - 1];
  if (!pt) return null;

  const span = Math.max(1, (pt.baseline_upper - pt.baseline_lower) * 2.5);
  const minVal = pt.baseline_mean - span / 2;
  const maxVal = pt.baseline_mean + span / 2;
  const toPct = (v: number) => Math.max(0, Math.min(100, ((v - minVal) / (maxVal - minVal)) * 100));

  const zoneLeft = toPct(pt.baseline_lower);
  const zoneWidth = Math.max(4, toPct(pt.baseline_upper) - zoneLeft);
  const markerPos = toPct(pt.value);
  const outOfRange = pt.value < pt.baseline_lower || pt.value > pt.baseline_upper;

  return (
    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-bold text-base">{formatSensorLabel(series.sensor)}</span>
        <span className="text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-300">
          {pt.value.toFixed(1)} {formatSensorUnit(series.sensor)}
        </span>
      </div>

      {/* Horizontal meter with green usual zone and marker */}
      <div
        className="relative h-5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-visible"
        role="img"
        aria-label={`${formatSensorLabel(series.sensor)} meter: ${sensorDiffSentence(series)}`}
      >
        <div
          className="absolute top-0 bottom-0 rounded-full bg-emerald-400/60 dark:bg-emerald-500/40 border border-risk-low"
          style={{ left: `${zoneLeft}%`, width: `${zoneWidth}%` }}
          title={`Usual zone: ${pt.baseline_lower.toFixed(1)} to ${pt.baseline_upper.toFixed(1)}`}
        />
        <div
          className={`absolute top-[-4px] w-3 h-7 rounded-full border-2 border-white shadow ${
            outOfRange ? 'bg-risk-high' : 'bg-primary'
          }`}
          style={{ left: `calc(${markerPos}% - 6px)` }}
          title={`Today: ${pt.value.toFixed(1)}`}
        />
      </div>

      <p className="text-sm text-slate-800 dark:text-slate-200">{sensorDiffSentence(series)}</p>
    </div>
  );
}

const ZONE_TO_SENSOR: Record<string, string> = {
  coolant: 'coolant_temp_c',
  oil: 'oil_pressure_kpa',
  battery: 'battery_voltage',
  fuel: 'fuel_rate_lph',
  engine: 'engine_load_pct',
};

export function BusDetailPage() {
  const { busId } = useParams<{ busId: string }>();
  const { selectedDay } = useSelectedDay();
  const detailQuery = useBusDetail(busId);
  const sensorsQuery = useBusSensors(busId, 60);
  const tyresQuery = useBusTyres(busId, 60);
  const tyreHistoryQuery = useBusTyreHistory(busId);
  const createFeedback = useCreateFeedback();

  const [stripSelectedDay, setStripSelectedDay] = useState<number | null>(null);
  const [selectedZoneMsg, setSelectedZoneMsg] = useState<string>('');
  const [decision, setDecision] = useState<FeedbackDecision>('schedule_docking');
  const [scheduleTier, setScheduleTier] = useState('Schedule-II');
  const [officerRole, setOfficerRole] = useState<OfficerRole>('Mechanical Foreman');
  const [officerCode, setOfficerCode] = useState('MF-01');
  const [outcome, setOutcome] = useState<InspectionOutcome>('pending');
  const [note, setNote] = useState('');

  const activeDay =
    stripSelectedDay ??
    detailQuery.data?.risk_history.find((pt) => pt.day === selectedDay)?.day ??
    detailQuery.data?.latest.day;

  const jobCardQuery = useBusJobCard(busId, activeDay);

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonCard />
        <Card className="p-5">
          <Skeleton className="h-56 w-full" />
        </Card>
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ErrorState
        message={(detailQuery.error as Error | null)?.message ?? 'Bus not found.'}
        onRetry={() => void detailQuery.refetch()}
      />
    );
  }

  const { latest, risk_history, recent_feedback } = detailQuery.data;
  const activeDayPoint =
    risk_history.find((pt) => pt.day === activeDay) ?? latest;
  const head = BAND_HEADLINE[activeDayPoint.risk_band];
  const HeadIcon = head.Icon;

  const activeReasons = [
    activeDayPoint.top_reason_1,
    activeDayPoint.top_reason_2,
    activeDayPoint.top_reason_3,
  ];
  const tyreLatestMap = Object.fromEntries(
    (tyresQuery.data?.series ?? []).map((s) => [
      s.tyre_position,
      s.points[s.points.length - 1],
    ])
  );

  // 14-day health strip ending at latest available day
  const stripDays = risk_history.slice(-14);

  // Pick top 3 sensors most responsible for today's alert
  const allSeries = sensorsQuery.data?.series ?? [];
  const chosenSensorNames: string[] = [];
  for (const reason of activeReasons) {
    const z = mapReasonToZone(reason);
    const sName = z ? ZONE_TO_SENSOR[z] : undefined;
    if (sName && !chosenSensorNames.includes(sName) && allSeries.some((s) => s.sensor === sName)) {
      chosenSensorNames.push(sName);
    }
  }
  for (const fallback of ['coolant_temp_c', 'oil_pressure_kpa', 'battery_voltage']) {
    if (chosenSensorNames.length >= 3) break;
    if (!chosenSensorNames.includes(fallback) && allSeries.some((s) => s.sensor === fallback)) {
      chosenSensorNames.push(fallback);
    }
  }
  const top3Series = chosenSensorNames
    .slice(0, 3)
    .map((name) => allSeries.find((s) => s.sensor === name)!)
    .filter(Boolean);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!busId) return;
    createFeedback.mutate(
      {
        bus_id: busId,
        day: activeDayPoint.day,
        decision,
        schedule_tier: scheduleTier,
        officer_role: officerRole,
        officer_code: officerCode.trim() || 'MF-00',
        inspection_outcome: outcome,
        note: note.trim(),
      },
      { onSuccess: () => setNote('') }
    );
  };

  return (
    <>
      <div className="space-y-6 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/overview"
            className="inline-flex items-center gap-1.5 min-h-[48px] text-sm font-semibold text-slate-700 hover:text-primary dark:text-slate-300"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Back to buses to check today
          </Link>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 min-h-[48px] px-4 rounded-xl bg-primary text-white text-sm font-semibold hover:opacity-90"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            Print Job Card
          </button>
        </div>

        {/* 1) Big Top Health Card + BusTopView */}
        <Card className={`p-6 space-y-3 ${head.cls}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <HeadIcon className="w-10 h-10 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-sm font-semibold opacity-80">
                  {busId} · Day {activeDayPoint.day}
                  {activeDayPoint.verification_status === 'pending_horizon' &&
                    ' · Still checking (need 7 more days)'}
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{head.word}</h1>
              </div>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-xs font-semibold uppercase">Breakdown chance</div>
              <div className="text-2xl font-bold">{formatScore(activeDayPoint.risk_score)} / 100</div>
            </div>
          </div>

          <p className="text-base font-medium text-body dark:text-slate-100">
            <strong>Why:</strong> {activeDayPoint.top_reason_1}
          </p>
          <p className="text-base font-bold text-body dark:text-slate-100">
            What to do: {head.action}
          </p>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-lg font-bold">Bus picture — problem parts highlighted</h2>
          <BusTopView
            enginePosition="rear"
            reasons={activeReasons}
            riskBand={activeDayPoint.risk_band}
            tyreLatest={tyreLatestMap}
            tyreHistory={tyreHistoryQuery.data?.history ?? []}
            hasServiceLog={false}
            onSelectZone={(_id, st) => setSelectedZoneMsg(`${st.label} (${st.severity}): ${st.message}`)}
          />
          {selectedZoneMsg && (
            <div className="p-3 rounded-lg border border-primary/30 bg-primary-tint/50 dark:bg-slate-800 text-sm">
              <strong>Selected part:</strong> {selectedZoneMsg}
            </div>
          )}
        </Card>

        {/* 2) 14-day Health Strip */}
        <Card className="p-5 space-y-3">
          <div>
            <h2 className="text-lg font-bold">Last 14 days</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Tap any day to see that day&apos;s plain message.
            </p>
          </div>
          <div className="grid grid-cols-7 sm:grid-cols-14 gap-2">
            {stripDays.map((pt) => {
              const info = BAND_HEADLINE[pt.risk_band];
              const Icon = info.Icon;
              const isSelected = pt.day === activeDayPoint.day;
              return (
                <button
                  key={pt.day}
                  type="button"
                  onClick={() => setStripSelectedDay(pt.day)}
                  aria-pressed={isSelected}
                  className={`min-h-[68px] p-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-center transition-all ${info.cls} ${
                    isSelected ? 'ring-2 ring-primary ring-offset-2' : ''
                  }`}
                >
                  <span className="text-[11px] font-bold tabular-nums">D{pt.day}</span>
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-[10px] font-semibold">{info.short}</span>
                </button>
              );
            })}
          </div>
          <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-800 text-sm">
            <strong>Day {activeDayPoint.day} message:</strong> {activeDayPoint.top_reason_1}
            {activeDayPoint.top_reason_2 ? ` · ${activeDayPoint.top_reason_2}` : ''}
          </div>
        </Card>

        {/* 3) Top 3 Sensor Meters + "See all readings" table */}
        <Card className="p-5 space-y-4">
          <div>
            <h2 className="text-lg font-bold">Main meters (green = this bus&apos;s usual level)</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              The 3 readings most connected to today&apos;s status.
            </p>
          </div>

          {sensorsQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <div className="space-y-3">
              {top3Series.map((s) => (
                <SensorMeter key={s.sensor} series={s} />
              ))}
            </div>
          )}

          <details className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <summary className="cursor-pointer font-semibold text-sm text-primary dark:text-indigo-300 flex items-center gap-1 min-h-[44px]">
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
              See all readings
            </summary>
            <div className="overflow-x-auto pt-2">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/50 text-left text-xs font-semibold uppercase">
                  <tr>
                    <th className="px-3 py-2">Reading</th>
                    <th className="px-3 py-2 text-right">Today</th>
                    <th className="px-3 py-2 text-right">Usual range</th>
                    <th className="px-3 py-2">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {allSeries.map((s) => {
                    const pt = s.points[s.points.length - 1];
                    if (!pt) return null;
                    const unit = formatSensorUnit(s.sensor);
                    return (
                      <tr key={s.sensor}>
                        <td className="px-3 py-2 font-medium">{formatSensorLabel(s.sensor)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {pt.value.toFixed(1)} {unit}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600 dark:text-slate-400">
                          {pt.baseline_lower.toFixed(1)} – {pt.baseline_upper.toFixed(1)} {unit}
                        </td>
                        <td className="px-3 py-2 text-xs">{sensorDiffSentence(s)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        </Card>

        {/* 5) Tyre 6-chip card + history + sandbox */}
        <BusSyncedRouteCard busId={busId!} />
      <BusOpsCards busId={busId!} />
      <OpsWhatIfSandbox busId={busId!} />
      <TyreAndSandboxSection busId={busId!} activeDay={activeDayPoint.day} />

        {/* "What did you decide?" Job Card Form + History */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5 space-y-4">
            <div>
              <h2 className="text-lg font-bold">What did you decide?</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Record your decision for {busId} (Day {activeDayPoint.day}). Use a staff code only — never a personal name.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5" role="group" aria-label="Decision options">
                {DECISION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDecision(opt.value)}
                    aria-pressed={decision === opt.value}
                    className={`min-h-[52px] px-3 py-2 rounded-xl border-2 text-sm font-bold transition-colors ${
                      decision === opt.value
                        ? 'bg-primary text-white border-primary'
                        : 'bg-bg dark:bg-slate-800 border-slate-300 dark:border-slate-700 hover:bg-primary-tint'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <label className="block space-y-1">
                  <span className="font-semibold">Inspection result</span>
                  <select
                    value={outcome}
                    onChange={(e) => setOutcome(e.target.value as InspectionOutcome)}
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-bg dark:bg-slate-800 px-3"
                  >
                    <option value="pending">Not checked yet</option>
                    <option value="fault_confirmed">Problem found</option>
                    <option value="no_fault_found">No problem found</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold">Service schedule</span>
                  <select
                    value={scheduleTier}
                    onChange={(e) => setScheduleTier(e.target.value)}
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-bg dark:bg-slate-800 px-3"
                  >
                    <option value="Schedule-I">Schedule-I</option>
                    <option value="Schedule-II">Schedule-II</option>
                    <option value="Schedule-III">Schedule-III</option>
                    <option value="Unscheduled">Unscheduled</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold">Staff role</span>
                  <select
                    value={officerRole}
                    onChange={(e) => setOfficerRole(e.target.value as OfficerRole)}
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-bg dark:bg-slate-800 px-3"
                  >
                    <option value="Mechanical Foreman">Mechanical Foreman</option>
                    <option value="Asst. Mechanical Foreman">Asst. Mechanical Foreman</option>
                    <option value="Asst. Works Superintendent">Asst. Works Superintendent</option>
                    <option value="Depot Manager">Depot Manager</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold">Staff code</span>
                  <input
                    type="text"
                    value={officerCode}
                    onChange={(e) => setOfficerCode(e.target.value)}
                    placeholder="e.g. MF-04"
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-bg dark:bg-slate-800 px-3"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-sm">
                <span className="font-semibold">Notes (optional)</span>
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Write what you found or fixed..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-bg dark:bg-slate-800 px-3 py-2"
                />
              </label>

              {createFeedback.isError && (
                <p className="text-sm text-risk-high">{(createFeedback.error as Error).message}</p>
              )}

              <button
                type="submit"
                disabled={createFeedback.isPending}
                className="w-full min-h-[52px] rounded-xl bg-primary text-white text-base font-bold hover:opacity-90 disabled:opacity-50"
              >
                {createFeedback.isPending ? 'Saving...' : 'Save decision'}
              </button>
            </form>
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-lg font-bold">Previous decisions</h2>
            {recent_feedback.length === 0 ? (
              <EmptyState
                title="No decisions saved yet"
                description="Saved decisions stay permanently as a workshop log."
              />
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-96 overflow-y-auto">
                {recent_feedback.map((item) => (
                  <div key={item.id} className="py-3 space-y-1 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-primary dark:text-indigo-300">
                        {DECISION_LABELS[item.decision] ?? item.decision}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">
                        Day {item.day} · {formatTimestamp(item.created_at_utc || item.created_at)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {item.officer_role || '—'} ({item.officer_code || '—'}) · Result:{' '}
                      <strong>{item.inspection_outcome || 'pending'}</strong>
                    </p>
                    {item.note && (
                      <p className="text-sm italic">&ldquo;{item.note}&rdquo;</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* 4) Collapsed Technical Details (closed by default) */}
        <details className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
          <summary className="cursor-pointer font-bold text-base text-primary dark:text-indigo-300 min-h-[44px] flex items-center gap-2">
            <ChevronDown className="w-5 h-5" aria-hidden="true" />
            Technical details (for the technical team)
          </summary>

          <div className="mt-4 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="p-4 flex flex-col items-center justify-center">
                <RiskGauge score={activeDayPoint.risk_score} band={activeDayPoint.risk_band} />
                <RiskBadge band={activeDayPoint.risk_band} />
              </Card>
              <Card className="md:col-span-2 p-4">
                <h3 className="text-sm font-bold mb-2">Breakdown chance over time</h3>
                <div className="h-56 w-full" role="img" aria-label="Technical risk score line chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={risk_history}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.25} />
                      <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <ReferenceLine x={activeDayPoint.day} stroke="#1D0A69" strokeDasharray="4 4" />
                      <Line
                        type="monotone"
                        dataKey="risk_score"
                        stroke="#B91C1C"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {allSeries.map((series) => {
                const label = formatSensorLabel(series.sensor);
                const unit = formatSensorUnit(series.sensor);
                const chartData = series.points.map((pt) => ({
                  day: pt.day,
                  value: pt.value,
                  baseline_mean: pt.baseline_mean,
                  band: [pt.baseline_lower, pt.baseline_upper] as [number, number],
                }));
                return (
                  <Card key={series.sensor} className="p-4">
                    <h3 className="text-xs font-semibold mb-2">
                      {label} {unit ? `(${unit})` : ''}
                    </h3>
                    <div className="h-44 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={chartData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" opacity={0.2} />
                          <XAxis dataKey="day" tick={{ fontSize: 10 }} />
                          <YAxis domain={['auto', 'auto']} tick={{ fontSize: 10 }} width={40} />
                          <Tooltip />
                          <Area
                            type="monotone"
                            dataKey="band"
                            stroke="none"
                            fill="#1D0A69"
                            fillOpacity={0.14}
                            isAnimationActive={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="baseline_mean"
                            stroke="#1D0A69"
                            strokeDasharray="4 3"
                            strokeWidth={1.2}
                            dot={false}
                            isAnimationActive={false}
                          />
                          <Line
                            type="monotone"
                            dataKey="value"
                            stroke="#150202"
                            strokeWidth={1.8}
                            dot={false}
                            isAnimationActive={false}
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        </details>
      </div>

      {/* Dedicated One-Page Print Job Card */}
      <section className="print-job-card" aria-hidden="true">
        <div style={{ borderBottom: '2px solid #1D0A69', paddingBottom: '8px', marginBottom: '12px' }}>
          <h1 style={{ fontSize: '18pt', fontWeight: 700, margin: 0 }}>
            Depot Job Card — {busId} (Day {activeDayPoint.day})
          </h1>
          <p style={{ fontSize: '9pt', margin: '4px 0 0' }}>
            Bus Co-Pilot · Decision support · Model v
            {jobCardQuery.data?.model_version ?? '—'}
          </p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
          <div><strong>Breakdown chance:</strong> {formatScore(activeDayPoint.risk_score)} / 100</div>
          <div><strong>Status:</strong> {head.word}</div>
          <div><strong>Verification:</strong> {activeDayPoint.verification_status ?? 'verified'}</div>
        </div>

        <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', marginBottom: '12px' }}>
          <div style={{ flex: 1 }}>
            <h2 style={{ fontSize: '12pt', fontWeight: 700, marginBottom: '6px' }}>
              Why this bus is flagged
            </h2>
            <ol style={{ margin: 0, paddingLeft: '18px' }}>
              <li>{activeDayPoint.top_reason_1}</li>
              <li>{activeDayPoint.top_reason_2}</li>
              <li>{activeDayPoint.top_reason_3}</li>
            </ol>
          </div>
          <div style={{ width: '160px' }}>
            <BusTopView
              compact
              enginePosition="rear"
              reasons={activeReasons}
              riskBand={activeDayPoint.risk_band}
              tyreLatest={tyreLatestMap}
              tyreHistory={tyreHistoryQuery.data?.history ?? []}
              hasServiceLog={false}
            />
          </div>
        </div>

        <div>
          <h2 style={{ fontSize: '12pt', fontWeight: 700, marginBottom: '4px' }}>
            Inspection Checklist ({jobCardQuery.data?.checklist_disclaimer ?? 'illustrative, validate with depot staff'})
          </h2>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10pt' }}>
            <thead>
              <tr>
                <th style={{ border: '1px solid #333', padding: '6px', textAlign: 'left', width: '40px' }}>Done</th>
                <th style={{ border: '1px solid #333', padding: '6px', textAlign: 'left', width: '140px' }}>Subsystem</th>
                <th style={{ border: '1px solid #333', padding: '6px', textAlign: 'left' }}>Check Item</th>
                <th style={{ border: '1px solid #333', padding: '6px', textAlign: 'center', width: '70px' }}>Priority</th>
              </tr>
            </thead>
            <tbody>
              {(jobCardQuery.data?.checklist ?? []).map((item) => (
                <tr key={item.subsystem}>
                  <td style={{ border: '1px solid #333', padding: '6px', textAlign: 'center' }}>☐</td>
                  <td style={{ border: '1px solid #333', padding: '6px', fontWeight: 600 }}>{item.subsystem}</td>
                  <td style={{ border: '1px solid #333', padding: '6px' }}>{item.check}</td>
                  <td style={{ border: '1px solid #333', padding: '6px', textAlign: 'center' }}>{item.priority}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
