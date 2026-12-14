import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Brain,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flag,
  Flame,
  Gauge,
  History,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type {
  HazardCategory,
  HazardSeverity,
  NavSection,
  RobotControlMode,
  ScenarioId,
  SimulationSettings,
  SimulationSpeed,
  SimulationStatePayload,
  VictimClassification,
} from './types.ts';
import { apiGet, apiPost } from './utils/api.ts';
import { AlertDrawer } from './components/AlertDrawer.tsx';
import { OverviewView } from './components/OverviewView.tsx';
import { LiveOperationsView } from './components/LiveOperationsView.tsx';
import { DisasterMapView } from './components/DisasterMapView.tsx';
import { RobotControlView } from './components/RobotControlView.tsx';
import { VictimDetectionView } from './components/VictimDetectionView.tsx';
import { HazardMonitoringView } from './components/HazardMonitoringView.tsx';
import { SensorsView } from './components/SensorsView.tsx';
import { MissionsView } from './components/MissionsView.tsx';
import { AiIntelligenceView } from './components/AiIntelligenceView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { SettingsView } from './components/SettingsView.tsx';

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'live', label: 'Live Operations', icon: Activity },
  { id: 'map', label: 'Disaster Map', icon: MapIcon },
  { id: 'control', label: 'Robot Control', icon: Bot },
  { id: 'victims', label: 'Victim Detection', icon: Users },
  { id: 'hazards', label: 'Hazard Monitoring', icon: Flame },
  { id: 'sensors', label: 'Environmental Sensors', icon: Gauge },
  { id: 'missions', label: 'Mission Management', icon: Flag },
  { id: 'ai', label: 'AI Intelligence', icon: Brain },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'history', label: 'Mission History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertDrawerOpen, setAlertDrawerOpen] = useState(false);
  const [simState, setSimState] = useState<SimulationStatePayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [nowClock, setNowClock] = useState(() => new Date());
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchInitialState = useCallback(async () => {
    try {
      const data = await apiGet<SimulationStatePayload>('/api/state');
      setSimState(data);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach simulation server.');
    }
  }, []);

  useEffect(() => {
    fetchInitialState();

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => setWsConnected(true);
    ws.onclose = () => setWsConnected(false);
    ws.onerror = () => setWsConnected(false);
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as { type: string; payload: SimulationStatePayload };
        if (msg.type === 'state' && msg.payload) {
          setSimState(msg.payload);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    return () => {
      ws.close();
    };
  }, [fetchInitialState]);

  const handleSimControl = async (
    action: 'start' | 'pause' | 'resume' | 'stop' | 'reset',
    speed?: SimulationSpeed,
  ) => {
    const next = await apiPost<SimulationStatePayload>('/api/simulation/control', { action, speed });
    setSimState(next);
  };

  const handleSwitchScenario = async (scenarioId: ScenarioId) => {
    const next = await apiPost<SimulationStatePayload>('/api/simulation/scenario', { scenarioId });
    setSimState(next);
  };

  const handleSetMode = async (mode: RobotControlMode) => {
    const next = await apiPost<SimulationStatePayload>('/api/robot/mode', { mode });
    setSimState(next);
  };

  const handleMoveCommand = async (
    command: 'forward' | 'backward' | 'left' | 'right' | 'stop' | 'emergency_stop',
  ) => {
    const res = await apiPost<{ ok: boolean; message: string; state: SimulationStatePayload }>(
      '/api/robot/move',
      { command },
    );
    setSimState(res.state);
    return { ok: res.ok, message: res.message };
  };

  const handleSetDestination = async (x: number, y: number) => {
    try {
      const res = await apiPost<{ ok: boolean; state: SimulationStatePayload }>(
        '/api/robot/destination',
        { x, y },
      );
      setSimState(res.state);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cannot set destination on blocked cell.');
      setTimeout(() => setErrorMsg(null), 3500);
    }
  };

  const handleEditCell = async (
    x: number,
    y: number,
    tool: 'obstacle' | 'victim' | 'hazard' | 'clear',
    hazardCategory?: HazardCategory,
    hazardSeverity?: HazardSeverity,
  ) => {
    try {
      const res = await apiPost<{ ok: boolean; state: SimulationStatePayload }>('/api/map/edit', {
        x,
        y,
        tool,
        hazardCategory,
        hazardSeverity,
      });
      setSimState(res.state);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Map edit rejected.');
      setTimeout(() => setErrorMsg(null), 3000);
    }
  };

  const handleResetMap = async () => {
    const next = await apiPost<SimulationStatePayload>('/api/map/reset');
    setSimState(next);
  };

  const handleUpdateVictim = async (id: string, status?: VictimClassification, notes?: string) => {
    const res = await apiPost<{ state: SimulationStatePayload }>(`/api/victims/${id}`, {
      status,
      notes,
    });
    setSimState(res.state);
  };

  const handleUpdateHazard = async (
    id: string,
    status?: 'Active' | 'Monitoring' | 'Reviewed',
    notes?: string,
  ) => {
    const res = await apiPost<{ state: SimulationStatePayload }>(`/api/hazards/${id}`, {
      status,
      notes,
    });
    setSimState(res.state);
  };

  const handleMarkAlertRead = async (id: string) => {
    const next = await apiPost<SimulationStatePayload>(`/api/alerts/${id}/read`);
    setSimState(next);
  };

  const handleClearReadAlerts = async () => {
    const next = await apiPost<SimulationStatePayload>('/api/alerts/clear-read');
    setSimState(next);
  };

  const handleCreateMission = async (input: {
    name: string;
    scenarioId: ScenarioId;
    startX: number;
    startY: number;
    destX: number;
    destY: number;
    autoStart: boolean;
  }) => {
    const res = await apiPost<{ state: SimulationStatePayload }>('/api/missions', input);
    setSimState(res.state);
  };

  const handleMissionAction = async (
    missionId: string,
    action: 'start' | 'pause' | 'resume' | 'complete' | 'abort',
  ) => {
    const next = await apiPost<SimulationStatePayload>(`/api/missions/${missionId}/action`, {
      action,
    });
    setSimState(next);
  };

  const handleCompareAlgorithms = async () => {
    const res = await apiPost<{ state: SimulationStatePayload }>('/api/ai/compare', {});
    setSimState(res.state);
  };

  const handleSaveSettings = async (partial: Partial<SimulationSettings>) => {
    const res = await apiPost<{ state: SimulationStatePayload }>('/api/settings', partial);
    setSimState(res.state);
  };

  const handleResetDatabase = async () => {
    const next = await apiPost<SimulationStatePayload>('/api/database/reset');
    setSimState(next);
  };

  const handleToggleStepMode = async (enabled: boolean) => {
    const next = await apiPost<SimulationStatePayload>('/api/simulation/step-mode', { enabled });
    setSimState(next);
  };

  const handleStepDecision = async (granularity: 'phase' | 'move') => {
    const res = await apiPost<{ executedMove: boolean; state: SimulationStatePayload }>(
      '/api/simulation/step',
      { granularity },
    );
    setSimState(res.state);
  };

  const unreadAlerts = simState?.alerts.filter((a) => !a.read).length ?? 0;
  const activeItem = NAV_ITEMS.find((n) => n.id === activeNav)!;

  return (
    <div className="flex min-h-screen bg-[#070B12] text-slate-100">
      {/* Permanent Sidebar (Desktop) */}
      <aside
        className={`hidden lg:flex flex-col border-r border-slate-800/90 bg-[#090E18] transition-all duration-200 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        } shrink-0`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/15 text-cyan-400">
              <Compass className="h-5 w-5" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="font-display text-base font-bold tracking-tight text-white truncate">
                  AgniX
                </div>
                <div className="text-[11px] text-slate-400 truncate">Disaster Intelligence</div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label="Toggle sidebar"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : 'border border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Operator Profile Footer */}
        <div className="border-t border-slate-800/80 p-3.5">
          <div className="flex items-center gap-3">
            <img
              src="/src/assets/images/operator_avatar_1797154171784.jpg"
              alt="Operator profile"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg object-cover border border-slate-700 shrink-0 bg-slate-900"
            />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="text-xs font-semibold text-white truncate">
                  {simState?.settings.operatorName ?? 'A. Sharma'}
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  {simState?.settings.operatorRole ?? 'Mission Lead'}
                </p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-black/70">
          <div className="flex w-72 flex-col border-r border-slate-800 bg-[#090E18] p-4">
            <div className="flex items-center justify-between pb-4 border-b border-slate-800">
              <span className="font-display text-base font-bold text-white">AgniX Command</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-xs font-medium ${
                      activeNav === item.id
                        ? 'bg-cyan-500/15 text-cyan-300'
                        : 'text-slate-400 hover:bg-slate-800/60 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Command Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-800/90 bg-[#070B12]/95 px-5 py-3.5 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-slate-800 p-2 text-slate-300 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base font-semibold text-white truncate">
                {activeItem.label}
              </h1>
              <p className="hidden sm:block text-[11px] text-slate-400 truncate">
                Intelligence in Crisis. Precision in Response.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-5 shrink-0">
            <div className="hidden md:flex items-center gap-3 font-mono text-xs text-slate-400">
              <span className={wsConnected ? 'text-emerald-400' : 'text-amber-400'}>
                {wsConnected ? '● Live Stream' : '○ Reconnecting'}
              </span>
              <span>·</span>
              <span>
                {nowClock.toLocaleDateString()} {nowClock.toLocaleTimeString([], { hour12: false })}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setAlertDrawerOpen(true)}
              className="relative inline-flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0D1422] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/40 transition-colors whitespace-nowrap shrink-0"
              aria-label="Open alerts and notifications"
            >
              <Bell className="h-4 w-4 text-cyan-400" />
              <span>Alerts</span>
              {unreadAlerts > 0 && (
                <span className="font-mono text-xs font-bold text-amber-400">({unreadAlerts})</span>
              )}
            </button>
          </div>
        </header>

        {/* Inline Error Banner if any action fails */}
        {errorMsg && (
          <div className="mx-5 mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
            {errorMsg}
          </div>
        )}

        {/* Active Module Content */}
        <main className="flex-1 p-5 md:p-6">
          {!simState ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-slate-800 bg-[#0D1422] text-sm text-slate-400">
              Connecting to AgniX simulation core...
            </div>
          ) : (
            <>
              {activeNav === 'overview' && (
                <OverviewView
                  state={simState}
                  onNavigate={setActiveNav}
                  onQuickControl={handleSimControl}
                />
              )}
              {activeNav === 'live' && (
                <LiveOperationsView
                  state={simState}
                  onControl={handleSimControl}
                  onSetDestination={handleSetDestination}
                  onToggleStepMode={handleToggleStepMode}
                  onStepDecision={handleStepDecision}
                  onEditCell={handleEditCell}
                />
              )}
              {activeNav === 'map' && (
                <DisasterMapView
                  state={simState}
                  onEditCell={handleEditCell}
                  onSetDestination={handleSetDestination}
                  onSwitchScenario={handleSwitchScenario}
                  onResetMap={handleResetMap}
                />
              )}
              {activeNav === 'control' && (
                <RobotControlView
                  state={simState}
                  onSetMode={handleSetMode}
                  onMoveCommand={handleMoveCommand}
                  onSetDestination={handleSetDestination}
                />
              )}
              {activeNav === 'victims' && (
                <VictimDetectionView
                  state={simState}
                  onUpdateVictim={handleUpdateVictim}
                  onLocateOnMap={() => setActiveNav('map')}
                />
              )}
              {activeNav === 'hazards' && (
                <HazardMonitoringView
                  state={simState}
                  onUpdateHazard={handleUpdateHazard}
                />
              )}
              {activeNav === 'sensors' && <SensorsView state={simState} />}
              {activeNav === 'missions' && (
                <MissionsView
                  state={simState}
                  onCreateMission={handleCreateMission}
                  onMissionAction={handleMissionAction}
                />
              )}
              {activeNav === 'ai' && (
                <AiIntelligenceView
                  state={simState}
                  onCompareAlgorithms={handleCompareAlgorithms}
                  onToggleStepMode={handleToggleStepMode}
                  onStepDecision={handleStepDecision}
                  onControl={handleSimControl}
                />
              )}
              {activeNav === 'analytics' && <AnalyticsView state={simState} />}
              {activeNav === 'history' && (
                <HistoryView activeMissionId={simState.activeMission.id} />
              )}
              {activeNav === 'settings' && (
                <SettingsView
                  state={simState}
                  onSaveSettings={handleSaveSettings}
                  onResetDatabase={handleResetDatabase}
                />
              )}
            </>
          )}
        </main>
      </div>

      <AlertDrawer
        open={alertDrawerOpen}
        alerts={simState?.alerts ?? []}
        onClose={() => setAlertDrawerOpen(false)}
        onMarkRead={handleMarkAlertRead}
        onClearRead={handleClearReadAlerts}
      />
    </div>
  );
}
