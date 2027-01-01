import { useState } from 'react';
import { ArrowLeft, Briefcase, Bus, Search, Shield, Wrench } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useFleetRisk } from '../api';
import { Card } from '../components/Card';
import { useSelectedDay } from '../context/DayContext';
import { useLanguage } from '../context/LanguageContext';
import { useRole, type UserRole } from '../context/RoleContext';
import { PLAIN } from '../i18n/plain';

export function RoleChooserPage() {
  const navigate = useNavigate();
  const { setRole, setSelectedBusId } = useRole();
  const { selectedDay } = useSelectedDay();
  const { lang } = useLanguage();
  const p = PLAIN[lang];

  const [pickingDriverBus, setPickingDriverBus] = useState(false);
  const [busSearch, setBusSearch] = useState('');

  const fleetQuery = useFleetRisk({
    day: selectedDay,
    search: busSearch,
    sort: 'bus_id',
    order: 'asc',
  });

  const roleCards: {
    role: UserRole;
    title: string;
    Icon: typeof Bus;
    desc: string;
    onClick: () => void;
  }[] = [
    {
      role: 'driver',
      title: p.roleDriver,
      Icon: Bus,
      desc: p.roleDriverDesc,
      onClick: () => {
        setPickingDriverBus(true);
      },
    },
    {
      role: 'mechanic',
      title: p.roleMechanic,
      Icon: Wrench,
      desc: p.roleMechanicDesc,
      onClick: () => {
        setSelectedBusId(null);
        setRole('mechanic');
        navigate('/overview');
      },
    },
    {
      role: 'manager',
      title: p.roleManager,
      Icon: Briefcase,
      desc: p.roleManagerDesc,
      onClick: () => {
        setSelectedBusId(null);
        setRole('manager');
        navigate('/overview');
      },
    },
  ];

  const chooseDriverBus = (busId: string) => {
    setRole('driver');
    setSelectedBusId(busId);
    navigate(`/buses/${encodeURIComponent(busId)}`);
  };

  if (pickingDriverBus) {
    const buses = fleetQuery.data?.items ?? [];
    return (
      <div className="max-w-3xl mx-auto py-6 sm:py-10 space-y-5">
        <button
          type="button"
          onClick={() => setPickingDriverBus(false)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary dark:text-indigo-300 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to roles</span>
        </button>

        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-primary dark:text-slate-100">
            Select your bus
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Pick the bus you are driving to view only its health, route, stops, and incident form.
          </p>
        </div>

        <label className="relative block">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" aria-hidden="true" />
          <input
            type="text"
            value={busSearch}
            onChange={(e) => setBusSearch(e.target.value)}
            placeholder="Search bus number (e.g. BUS-032)…"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-bg dark:bg-slate-900 text-sm"
          />
        </label>

        <Card className="p-2 max-h-[440px] overflow-y-auto space-y-1.5">
          {buses.map((b) => (
            <button
              key={b.bus_id}
              type="button"
              onClick={() => chooseDriverBus(b.bus_id)}
              className="w-full text-left px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-primary hover:bg-primary-tint/50 dark:hover:bg-slate-800 flex items-center justify-between gap-3 transition-colors"
            >
              <div className="min-w-0">
                <div className="font-bold text-primary dark:text-slate-100 flex items-center gap-2">
                  <Bus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{b.bus_id}</span>
                  {b.route_short_name && (
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200 text-xs font-bold">
                      Route {b.route_short_name}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                  {b.route_long_name || 'Assigned city corridor'}
                  {b.first_departure_time ? ` · First departure ${b.first_departure_time}` : ''}
                </div>
              </div>
              <span className="text-xs font-semibold text-primary dark:text-indigo-300 shrink-0">
                Open →
              </span>
            </button>
          ))}
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto py-8 sm:py-12 space-y-6">
      <div className="text-center space-y-2">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-primary dark:text-slate-100">
          {p.chooseRoleTitle}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400">
          Pick your role to continue.
        </p>
      </div>

      <div className="space-y-4">
        {roleCards.map(({ role, title, Icon, desc, onClick }) => (
          <button
            key={role}
            type="button"
            onClick={onClick}
            className="w-full min-h-[90px] text-left rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-bg dark:bg-slate-900 hover:border-primary hover:bg-primary-tint/60 dark:hover:bg-slate-800 p-5 flex items-center gap-4 transition-colors shadow-xs"
          >
            <div className="w-13 h-13 rounded-xl bg-primary text-white flex items-center justify-center shrink-0">
              <Icon className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-0.5 min-w-0">
              <div className="text-lg font-bold text-primary dark:text-slate-100">{title}</div>
              <p className="text-sm text-slate-600 dark:text-slate-400">{desc}</p>
            </div>
          </button>
        ))}
      </div>

      <div className="text-center pt-2">
        <Link
          to="/model"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary dark:text-indigo-300 underline underline-offset-2"
        >
          <Shield className="w-3.5 h-3.5" aria-hidden="true" />
          {p.technicalTeam}
        </Link>
      </div>
    </div>
  );
}
