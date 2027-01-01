import { useState } from 'react';
import {
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CircleDot,
  HelpCircle,
  MapPin,
  Navigation,
  Send,
  Volume2,
  Wrench,
} from 'lucide-react';
import { useCreateIncident, useFleetRisk, useIncidentDetail } from '../api';
import { BusTopView } from '../components/BusTopView';
import { Card } from '../components/Card';
import { DictateButton, ReadAloudButton } from '../components/VoiceControls';
import { useSelectedDay } from '../context/DayContext';
import { useLanguage } from '../context/LanguageContext';
import { useRole } from '../context/RoleContext';
import type { IncidentType } from '../types';

const PROBLEM_OPTIONS: {
  key: string;
  apiType: IncidentType;
  en: string;
  te: string;
  hint: string;
  Icon: typeof CircleDot;
}[] = [
  {
    key: 'flat_tyre',
    apiType: 'puncture',
    en: 'Flat tyre',
    te: 'పంక్చర్ టైర్', // needs native-speaker review
    hint: 'Air gone or nail in a tyre',
    Icon: CircleDot,
  },
  {
    key: 'engine_trouble',
    apiType: 'engine_failure',
    en: 'Engine trouble',
    te: 'ఇంజిన్ సమస్య', // needs native-speaker review
    hint: 'Bus lost power, stalled, or warning light on',
    Icon: Wrench,
  },
  {
    key: 'noise_smell',
    apiType: 'other',
    en: 'Strange noise or smell',
    te: 'వింత శబ్దం లేదా వాసన', // needs native-speaker review
    hint: 'Smoke, burning smell, or loud knocking',
    Icon: Volume2,
  },
  {
    key: 'accident',
    apiType: 'accident',
    en: 'Accident',
    te: 'ప్రమాదం', // needs native-speaker review
    hint: 'Collision or body damage',
    Icon: AlertOctagon,
  },
  {
    key: 'something_else',
    apiType: 'other',
    en: 'Something else',
    te: 'మరేదైనా సమస్య', // needs native-speaker review
    hint: 'Door, brake, lights, or other issue',
    Icon: HelpCircle,
  },
];

const TYRE_NAMES: Record<string, string> = {
  tyre_fl_kpa: 'Front Left (FL)',
  tyre_fr_kpa: 'Front Right (FR)',
  tyre_rlo_kpa: 'Rear Left Outer (RLO)',
  tyre_rli_kpa: 'Rear Left Inner (RLI)',
  tyre_rri_kpa: 'Rear Right Inner (RRI)',
  tyre_rro_kpa: 'Rear Right Outer (RRO)',
};

function friendlyIncidentStatus(status: string): string {
  if (status === 'resolved') return 'Resolved';
  if (status === 'backup_dispatched') return 'Backup being arranged';
  return 'Received';
}

export function DriverReportPage() {
  const { lang } = useLanguage();
  const { selectedBusId } = useRole();
  const { selectedDay } = useSelectedDay();
  const riskQuery = useFleetRisk({ day: selectedDay, sort: 'bus_id', order: 'asc' });
  const createIncident = useCreateIncident();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [busId, setBusId] = useState(selectedBusId || 'BUS-001');
  const [problemKey, setProblemKey] = useState('flat_tyre');
  const [tyrePosition, setTyrePosition] = useState('tyre_fl_kpa');
  const [reporterCode, setReporterCode] = useState('DRV-01');
  const [note, setNote] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [geoMsg, setGeoMsg] = useState(
    'Tap "Share my location". If location is blocked or off HTTPS, we will use this bus\'s last known position.'
  );
  const [createdId, setCreatedId] = useState<number | undefined>(undefined);

  const liveDetail = useIncidentDetail(createdId);
  const busOptions = riskQuery.data?.items.map((r) => r.bus_id) ?? ['BUS-001'];
  const selectedProblem = PROBLEM_OPTIONS.find((p) => p.key === problemKey) ?? PROBLEM_OPTIONS[0];
  const isTyreProblem = selectedProblem.apiType === 'puncture';

  const handleNextFromStep1 = () => {
    setStep(isTyreProblem ? 2 : 3);
  };

  const handleBackFromStep3 = () => {
    setStep(isTyreProblem ? 2 : 1);
  };

  const handleShareLocation = () => {
    if (!('geolocation' in navigator)) {
      setCoords(null);
      setGeoMsg(
        'Your device blocked GPS (requires HTTPS). We will use this bus\'s last known position.'
      );
      return;
    }
    setGeoMsg('Getting your location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lon: Number(pos.coords.longitude.toFixed(6)),
        });
        setGeoMsg('Location captured from your device GPS.');
      },
      () => {
        setCoords(null);
        setGeoMsg(
          'Location was blocked or unavailable (requires HTTPS). We will use this bus\'s last known position.'
        );
      },
      { timeout: 6000 }
    );
  };

  const handleSend = () => {
    createIncident.mutate(
      {
        bus_id: busId,
        incident_type: selectedProblem.apiType,
        tyre_position: isTyreProblem ? tyrePosition : null,
        cause_hint: isTyreProblem ? 'external' : 'unknown',
        reported_by_code: reporterCode.trim() || 'DRV-00',
        lat: coords?.lat ?? null,
        lon: coords?.lon ?? null,
        note: note.trim(),
      },
      {
        onSuccess: (created) => {
          setCreatedId(created.incident_id);
          setStep(5);
        },
      }
    );
  };

  const handleStartNew = () => {
    setCreatedId(undefined);
    setNote('');
    setCoords(null);
    setStep(1);
  };

  return (
    <div className="max-w-xl mx-auto space-y-5 text-[18px] leading-relaxed">
      {/* Step indicator (steps 1-4) */}
      {step <= 4 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-sm font-semibold text-slate-600 dark:text-slate-400">
            <span>Step {step} of 4</span>
            <ReadAloudButton
              text={
                step === 1
                  ? 'Step 1: What happened? Pick your bus and tap the problem.'
                  : step === 2
                  ? 'Step 2: Tap the flat tyre on the bus picture.'
                  : step === 3
                  ? 'Step 3: Share your location so the depot knows where to look.'
                  : 'Step 4: Check your details and tap Send to depot.'
              }
            />
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className={`h-2 rounded-full ${
                  n <= step ? 'bg-primary' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* STEP 1: What happened? */}
      {step === 1 && (
        <Card className="p-5 space-y-5">
          <h1 className="text-2xl font-bold">
            {lang === 'te' ? 'ఏమి జరిగింది?' : 'What happened?'}
          </h1>

          <label className="block space-y-1">
            <span className="text-base font-semibold">Bus number</span>
            <select
              value={busId}
              onChange={(e) => setBusId(e.target.value)}
              className="w-full min-h-[56px] rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-bg dark:bg-slate-800 px-3 text-lg font-semibold"
            >
              {busOptions.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <span className="block text-sm text-slate-600 dark:text-slate-400">
              Choose the code painted on your bus.
            </span>
          </label>

          <div className="space-y-3" role="group" aria-label="Problem type">
            {PROBLEM_OPTIONS.map(({ key, en, te, hint, Icon }) => (
              <button
                key={key}
                type="button"
                onClick={() => setProblemKey(key)}
                aria-pressed={problemKey === key}
                className={`w-full min-h-[68px] p-4 rounded-xl border-2 text-left flex items-center gap-3.5 transition-colors ${
                  problemKey === key
                    ? 'bg-primary text-white border-primary'
                    : 'bg-bg dark:bg-slate-900 border-slate-300 dark:border-slate-700 hover:bg-primary-tint'
                }`}
              >
                <Icon className="w-7 h-7 shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-bold text-lg">{lang === 'te' ? te : en}</div>
                  <div
                    className={`text-sm ${
                      problemKey === key ? 'text-indigo-100' : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {hint}
                  </div>
                </div>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleNextFromStep1}
            className="w-full min-h-[56px] rounded-xl bg-primary text-white text-lg font-bold inline-flex items-center justify-center gap-2 hover:opacity-90"
          >
            <span>Next</span>
            <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </Card>
      )}

      {/* STEP 2: Tap where on the bus (tyre problems only) */}
      {step === 2 && (
        <Card className="p-5 space-y-5">
          <h1 className="text-2xl font-bold">
            {lang === 'te' ? 'బస్సులో ఏ టైర్?' : 'Tap which tyre on the bus'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Tap the affected tyre on the picture below.
          </p>

          <BusTopView
            tyrePickerOnly
            selectedTyre={tyrePosition}
            onSelectZone={(zoneId) => {
              if (zoneId.startsWith('tyre_')) setTyrePosition(zoneId);
            }}
          />

          <p className="text-center font-bold text-primary dark:text-indigo-300">
            Selected: {TYRE_NAMES[tyrePosition] ?? tyrePosition}
          </p>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[56px] rounded-xl border-2 border-slate-300 dark:border-slate-700 font-bold inline-flex items-center justify-center gap-1"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="min-h-[56px] rounded-xl bg-primary text-white font-bold inline-flex items-center justify-center gap-1"
            >
              Next
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </Card>
      )}

      {/* STEP 3: Share my location */}
      {step === 3 && (
        <Card className="p-5 space-y-5">
          <h1 className="text-2xl font-bold">
            {lang === 'te' ? 'మీ లోకేషన్ పంచుకోండి' : 'Share my location'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Helps the depot team see where your bus is stopped.
          </p>

          <button
            type="button"
            onClick={handleShareLocation}
            className="w-full min-h-[64px] rounded-xl bg-primary-tint dark:bg-slate-800 border-2 border-primary text-primary dark:text-indigo-200 font-bold inline-flex items-center justify-center gap-2"
          >
            <Navigation className="w-6 h-6" aria-hidden="true" />
            Share my location
          </button>

          <div className="p-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm flex items-start gap-2.5">
            <MapPin className="w-5 h-5 text-primary dark:text-indigo-300 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{geoMsg}</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleBackFromStep3}
              className="min-h-[56px] rounded-xl border-2 border-slate-300 dark:border-slate-700 font-bold inline-flex items-center justify-center gap-1"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="min-h-[56px] rounded-xl bg-primary text-white font-bold inline-flex items-center justify-center gap-1"
            >
              Next
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </Card>
      )}

      {/* STEP 4: Check and Send */}
      {step === 4 && (
        <Card className="p-5 space-y-5">
          <h1 className="text-2xl font-bold">
            {lang === 'te' ? 'సరిచూసి పంపండి' : 'Check and Send'}
          </h1>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5 text-base">
            <p><strong>Bus:</strong> {busId}</p>
            <p><strong>Problem:</strong> {selectedProblem.en}</p>
            {isTyreProblem && (
              <p><strong>Tyre:</strong> {TYRE_NAMES[tyrePosition] ?? tyrePosition}</p>
            )}
            <p>
              <strong>Location:</strong>{' '}
              {coords ? 'Device GPS captured' : 'Last known bus position'}
            </p>
          </div>

          <label className="block space-y-1">
            <span className="text-base font-semibold">Your staff code</span>
            <input
              type="text"
              value={reporterCode}
              onChange={(e) => setReporterCode(e.target.value)}
              className="w-full min-h-[56px] rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-bg dark:bg-slate-800 px-3"
            />
            <span className="block text-sm text-slate-600 dark:text-slate-400">
              Use a short code (like DRV-01), never your full name.
            </span>
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="driver-note" className="text-base font-semibold">
                Short note (optional)
              </label>
              <DictateButton
                onTranscript={(spoken) =>
                  setNote((prev) => (prev ? `${prev} ${spoken}` : spoken))
                }
              />
            </div>
            <textarea
              id="driver-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Example: Stopped near main bus stand..."
              className="w-full rounded-xl border-2 border-slate-300 dark:border-slate-700 bg-bg dark:bg-slate-800 px-3 py-2 text-base"
            />
            <span className="block text-sm text-slate-600 dark:text-slate-400">
              Add a landmark if it helps the depot team find the bus.
            </span>
          </div>

          {createIncident.isError && (
            <p className="text-sm text-risk-high font-semibold">
              {(createIncident.error as Error).message}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="min-h-[56px] rounded-xl border-2 border-slate-300 dark:border-slate-700 font-bold inline-flex items-center justify-center gap-1"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              Back
            </button>
            <button
              type="button"
              disabled={createIncident.isPending}
              onClick={handleSend}
              className="min-h-[56px] rounded-xl bg-risk-low text-white font-bold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-50"
            >
              <Send className="w-5 h-5" aria-hidden="true" />
              {createIncident.isPending ? 'Sending...' : 'Send to depot'}
            </button>
          </div>
        </Card>
      )}

      {/* FINAL SCREEN: The depot has been informed (NO promised arrival times!) */}
      {step === 5 && createdId !== undefined && (
        <Card className="p-6 border-2 border-risk-low bg-emerald-50 dark:bg-emerald-950/30 space-y-4 text-center">
          <CheckCircle2 className="w-14 h-14 text-risk-low mx-auto" aria-hidden="true" />
          <h1 className="text-2xl font-bold text-risk-low">
            The depot has been informed
          </h1>
          <p className="text-lg font-bold tabular-nums">
            Reference number: #{createdId}
          </p>
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-base">
            <strong>Current status:</strong>{' '}
            {friendlyIncidentStatus(liveDetail.data?.status ?? 'reported')}
          </div>
          <p className="text-sm text-slate-700 dark:text-slate-300">
            This line updates automatically every 15 seconds. Stay safely stopped off the road and
            wait for depot instructions.
          </p>
          <button
            type="button"
            onClick={handleStartNew}
            className="w-full min-h-[56px] rounded-xl bg-primary text-white text-base font-bold"
          >
            Report another problem
          </button>
        </Card>
      )}
    </div>
  );
}
