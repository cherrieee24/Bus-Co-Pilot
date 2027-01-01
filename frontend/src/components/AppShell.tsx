import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bus,
  Calendar,
  FileWarning,
  HelpCircle,
  Home,
  LayoutDashboard,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Siren,
  Wrench,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useHealth, useIncidents } from '../api';
import { useSelectedDay } from '../context/DayContext';
import { useLanguage } from '../context/LanguageContext';
import { useRole, type UserRole } from '../context/RoleContext';
import { useTheme, type DisplayMode } from '../context/ThemeContext';
import { PLAIN } from '../i18n/plain';
import { AccessibilityModal } from './AccessibilityModal';
import { BusWheelLogo } from './BusWheelLogo';
import { CoachTourModal } from './CoachTourModal';

interface NavChild {
  to: string;
  label: string;
  icon: typeof Home;
  badge?: number;
}

interface NavGroup {
  id: string;
  label: string;
  to?: string;
  icon: typeof Home;
  children?: NavChild[];
  roles: (UserRole | 'all')[];
}

export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const { mode, setMode, fontScale, decreaseFont, resetFont, increaseFont } = useTheme();
  const { lang, setLang, t } = useLanguage();
  const p = PLAIN[lang];
  const { role, setRole, selectedBusId, setSelectedBusId } = useRole();
  const { selectedDay, setSelectedDay, availableDays, isLoading } = useSelectedDay();
  const healthQuery = useHealth();
  const incidentsQuery = useIncidents(undefined, 15_000);
  const openIncidentCount = (incidentsQuery.data?.items ?? []).filter(
    (i) => i.status !== 'resolved'
  ).length;
  const [a11yOpen, setA11yOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);

  const isLanding = location.pathname === '/';
  // Show safety banner ONLY inside Driver pages — NEVER on the landing page!
  const isDriverView = !isLanding && (role === 'driver' || location.pathname === '/report');
  const onRoutesSection = location.pathname.startsWith('/routes');
  const showModuleToggle = !isLanding && (role === 'manager' || role === 'mechanic');

  // Auto-open coach tour on first visit for each role
  useEffect(() => {
    if (!role || isLanding) return;
    const key = `fleet-tour-seen-${role}`;
    if (!window.localStorage.getItem(key)) {
      setTourOpen(true);
      window.localStorage.setItem(key, '1');
    }
  }, [role, isLanding]);

  const ROLE_LABELS: Record<UserRole, string> = {
    driver: p.roleDriver,
    mechanic: p.roleMechanic,
    manager: p.roleManager,
    route_planner: p.roleRoutePlanner,
  };

  const canSee = (allowed: (UserRole | 'all')[]) => {
    if (!role) return allowed.includes('all');
    return allowed.includes('all') || allowed.includes(role);
  };

  // Dedicated bus-scoped sidebar for Driver
  const driverNavGroups: NavGroup[] = [
    ...(selectedBusId
      ? [
          {
            id: 'my-bus',
            label: `My Bus (${selectedBusId})`,
            to: `/buses/${encodeURIComponent(selectedBusId)}`,
            icon: Bus,
            roles: ['driver'] as (UserRole | 'all')[],
          },
          {
            id: 'my-route',
            label: 'My Route',
            to: `/routes?bus=${encodeURIComponent(selectedBusId)}`,
            icon: MapPin,
            roles: ['driver'] as (UserRole | 'all')[],
          },
        ]
      : []),
    {
      id: 'report',
      label: p.navReport,
      to: '/report',
      icon: FileWarning,
      roles: ['driver'],
    },
    {
      id: 'help',
      label: p.navHelp,
      to: '/help',
      icon: HelpCircle,
      roles: ['driver'],
    },
  ];

  // Unified sidebar for Mechanic & Manager (plus Route Planner fallback)
  const staffNavGroups: NavGroup[] = [
    {
      id: 'today',
      label: p.navToday,
      to: '/today',
      icon: Home,
      roles: ['all'],
    },
    {
      id: 'fleet-health',
      label: p.navFleetHealth,
      icon: Wrench,
      roles: ['mechanic', 'manager', 'route_planner'],
      children:
        role === 'mechanic'
          ? [{ to: '/overview', label: p.navBusesToCheck, icon: LayoutDashboard }]
          : [
              { to: '/overview', label: p.navBusesToCheck, icon: LayoutDashboard },
              { to: '/buses', label: p.navAllBuses, icon: Bus },
            ],
    },
    {
      id: 'routes',
      label: p.navRoutes,
      to: '/routes',
      icon: MapPin,
      roles: ['manager', 'mechanic', 'route_planner'],
    },
    {
      id: 'incidents',
      label: p.navIncidents,
      icon: Siren,
      roles: ['mechanic', 'manager'],
      children:
        role === 'mechanic'
          ? [
              {
                to: '/incidents',
                label: p.navOpenIncidents,
                icon: Siren,
                badge: openIncidentCount,
              },
            ]
          : [
              { to: '/report', label: p.navReport, icon: FileWarning },
              {
                to: '/incidents',
                label: p.navOpenIncidents,
                icon: Siren,
                badge: openIncidentCount,
              },
            ],
    },
    {
      id: 'reports',
      label: p.navReports,
      icon: BarChart3,
      roles: ['manager', 'route_planner'],
      children: [
        { to: '/model', label: p.navModelResults, icon: BarChart3 },
        { to: '/governance', label: p.navGovernance, icon: ShieldCheck },
      ],
    },
    {
      id: 'help',
      label: p.navHelp,
      to: '/help',
      icon: HelpCircle,
      roles: ['all'],
    },
  ];

  const visibleGroups =
    role === 'driver' ? driverNavGroups : staffNavGroups.filter((g) => canSee(g.roles));

  const handleChangeRole = () => {
    setRole(null);
    setSelectedBusId(null);
    navigate('/');
  };

  const modelVersion = healthQuery.data?.model_version ?? '—';
  const trainedAt = healthQuery.data?.trained_at_utc ?? '—';
  const largeTextClass = role === 'driver' || role === 'mechanic' ? 'text-[18px]' : '';
  const showSidebar = !isLanding;

  return (
    <div className="min-h-screen flex flex-col bg-bg text-body dark:bg-slate-950 dark:text-slate-100">
      {/* Top Accessibility Bar */}
      <div className="bg-slate-100 dark:bg-slate-900 border-b border-slate-300 dark:border-slate-800 px-4 py-1.5 text-xs">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <a
            href="#main-content"
            className="font-semibold text-primary dark:text-indigo-300 hover:underline focus:outline-none"
          >
            {t.skipToMain}
          </a>

          <div className="flex flex-wrap items-center gap-3">
            {/* Font size A- / A / A+ */}
            <div className="inline-flex items-center border border-slate-300 dark:border-slate-700 rounded overflow-hidden">
              <button
                type="button"
                onClick={decreaseFont}
                aria-label="Decrease text size"
                disabled={fontScale <= 90}
                className="px-2 py-0.5 font-medium hover:bg-primary-tint dark:hover:bg-slate-800 disabled:opacity-40"
              >
                A-
              </button>
              <button
                type="button"
                onClick={resetFont}
                aria-label="Reset text size to 100%"
                className="px-2 py-0.5 font-semibold border-x border-slate-300 dark:border-slate-700 hover:bg-primary-tint dark:hover:bg-slate-800"
              >
                A
              </button>
              <button
                type="button"
                onClick={increaseFont}
                aria-label="Increase text size"
                disabled={fontScale >= 125}
                className="px-2 py-0.5 font-medium hover:bg-primary-tint dark:hover:bg-slate-800 disabled:opacity-40"
              >
                A+
              </button>
            </div>

            {/* Display mode */}
            <div
              className="inline-flex items-center border border-slate-300 dark:border-slate-700 rounded overflow-hidden"
              role="group"
              aria-label="Display contrast mode"
            >
              {(
                [
                  ['normal', t.modeNormal],
                  ['high-contrast', t.modeHighContrast],
                  ['dark', t.modeDark],
                ] as [DisplayMode, string][]
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setMode(value)}
                  aria-pressed={mode === value}
                  className={`px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    mode === value
                      ? 'bg-primary text-white'
                      : 'hover:bg-primary-tint dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Language toggle */}
            <div
              className="inline-flex items-center border border-slate-300 dark:border-slate-700 rounded overflow-hidden"
              role="group"
              aria-label="Language"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-2 py-0.5 text-[11px] font-medium ${
                  lang === 'en'
                    ? 'bg-primary text-white'
                    : 'hover:bg-primary-tint dark:hover:bg-slate-800'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLang('te')}
                aria-pressed={lang === 'te'}
                className={`px-2 py-0.5 text-[11px] font-medium ${
                  lang === 'te'
                    ? 'bg-primary text-white'
                    : 'hover:bg-primary-tint dark:hover:bg-slate-800'
                }`}
              >
                తెలుగు
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Header landmark */}
      <header role="banner" className="bg-bg dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <Link to="/" className="flex items-center gap-2.5 min-w-0 shrink-0">
              <BusWheelLogo className="w-9 h-9 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm sm:text-base font-bold leading-tight truncate text-primary dark:text-slate-100">
                  {t.appTitle}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate flex items-center gap-1">
                  <Bus className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>
                    {role && !isLanding
                      ? `${ROLE_LABELS[role]}${selectedBusId && role === 'driver' ? ` · ${selectedBusId}` : ''}`
                      : t.appSubtitle}
                  </span>
                </div>
              </div>
            </Link>

            {/* Top-left [ Fleet Health | Route Engine ] toggle for Manager & Mechanic */}
            {showModuleToggle && (
              <div
                role="navigation"
                aria-label="Module switcher"
                className="hidden sm:inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1 gap-1"
              >
                <Link
                  to="/overview"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    !onRoutesSection
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{p.moduleFleetHealth}</span>
                </Link>
                <Link
                  to="/routes"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    onRoutesSection
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{p.moduleRouteEngine}</span>
                </Link>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 lg:gap-3 shrink-0">
            {!isLanding && role && (
              <button
                type="button"
                onClick={handleChangeRole}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-primary-tint dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{role === 'driver' ? 'Switch bus / role' : p.changeRole}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setTourOpen(true)}
              aria-label="Open quick guide"
              title="Quick guide"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full border-2 border-primary text-primary dark:text-indigo-200 dark:border-indigo-400 font-bold text-sm hover:bg-primary-tint dark:hover:bg-slate-800 shrink-0"
            >
              ?
            </button>

            {!isLanding && (
              <label className="inline-flex items-center gap-1 text-xs text-slate-700 dark:text-slate-300">
                <Calendar className="w-4 h-4 text-slate-500" aria-hidden="true" />
                <span className="sr-only">{t.dayLabel}</span>
                <select
                  value={selectedDay ?? ''}
                  disabled={isLoading || availableDays.length === 0}
                  onChange={(e) => setSelectedDay(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-bg dark:bg-slate-800 px-2 py-1.5 text-xs font-semibold"
                >
                  {availableDays.length === 0 ? (
                    <option value="">...</option>
                  ) : (
                    availableDays.map((d) => (
                      <option key={d} value={d}>
                        {t.dayLabel} {d}
                      </option>
                    ))
                  )}
                </select>
              </label>
            )}
          </div>
        </div>

        {/* Safety banner shown ONLY inside Driver views (never on landing page!) */}
        {isDriverView && (
          <div
            role="alert"
            className="bg-red-700 text-white px-4 py-2 text-sm font-bold flex items-center justify-center gap-2 text-center"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Use this only when the bus is safely stopped.</span>
          </div>
        )}
      </header>

      {/* Body: Left Sidebar + Main */}
      <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
        {showSidebar && (
          <aside
            aria-label="Sidebar navigation"
            className="hidden md:flex md:flex-col w-60 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-bg dark:bg-slate-900/60 p-3 gap-1"
          >
            <nav className="space-y-2">
              {visibleGroups.map((group) => {
                const GroupIcon = group.icon;
                if (group.to) {
                  return (
                    <NavLink
                      key={group.id}
                      to={group.to}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                          isActive
                            ? 'bg-primary-tint text-primary dark:bg-indigo-500/20 dark:text-indigo-200'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`
                      }
                    >
                      <GroupIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{group.label}</span>
                    </NavLink>
                  );
                }

                return (
                  <div key={group.id} className="space-y-0.5 pt-1">
                    <div className="flex items-center gap-2 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <GroupIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{group.label}</span>
                    </div>
                    <div className="space-y-0.5 pl-2">
                      {(group.children ?? []).map((child) => {
                        const ChildIcon = child.icon;
                        return (
                          <NavLink
                            key={child.to}
                            to={child.to}
                            className={({ isActive }) =>
                              `flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                                isActive
                                  ? 'bg-primary-tint text-primary dark:bg-indigo-500/20 dark:text-indigo-200 font-semibold'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`
                            }
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <ChildIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span className="truncate">{child.label}</span>
                            </span>
                            {child.badge && child.badge > 0 ? (
                              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-risk-high text-white text-[10px] font-bold tabular-nums">
                                {child.badge}
                              </span>
                            ) : null}
                          </NavLink>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </nav>

            <div className="mt-auto pt-4 border-t border-slate-200 dark:border-slate-800 px-3">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Bus Co-Pilot · Fleet Health &amp; Routes
              </p>
            </div>
          </aside>
        )}

        {/* Main landmark */}
        <main
          id="main-content"
          className={`flex-1 min-w-0 px-4 sm:px-6 py-6 ${largeTextClass}`}
        >
          <Outlet />
        </main>
      </div>

      {/* Footer landmark */}
      <footer role="contentinfo" className="bg-primary text-white mt-auto">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-xs">
          <div className="space-y-1">
            <p className="font-medium">
              {t.footerModelVersion}: <span className="font-mono">{modelVersion}</span> ·{' '}
              {t.footerTrainedAt}: <span className="font-mono">{trainedAt}</span>
            </p>
            <p className="text-indigo-100/90">{t.footerDisclaimer}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setA11yOpen(true)}
              className="underline underline-offset-2 hover:text-indigo-200 font-medium"
            >
              {t.footerAccessibility}
            </button>
            <Link
              to="/model"
              className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-indigo-200 font-medium"
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{p.navModelResults}</span>
            </Link>
            <Link
              to="/governance"
              className="underline underline-offset-2 hover:text-indigo-200 font-medium"
            >
              {t.footerGovernance}
            </Link>
          </div>
        </div>
      </footer>

      <AccessibilityModal open={a11yOpen} onClose={() => setA11yOpen(false)} />
      <CoachTourModal open={tourOpen} role={role} onClose={() => setTourOpen(false)} />
    </div>
  );
}
