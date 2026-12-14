import React, { useState } from 'react';
import { CheckCircle, Pause, Play, Plus, XOctagon } from 'lucide-react';
import type { ScenarioId, SimulationStatePayload } from '../types.ts';
import { formatDuration, formatTime } from '../utils/api.ts';
import { ConfirmModal } from './ConfirmModal.tsx';

interface MissionsViewProps {
  state: SimulationStatePayload;
  onCreateMission: (input: {
    name: string;
    scenarioId: ScenarioId;
    startX: number;
    startY: number;
    destX: number;
    destY: number;
    autoStart: boolean;
  }) => Promise<void>;
  onMissionAction: (
    missionId: string,
    action: 'start' | 'pause' | 'resume' | 'complete' | 'abort',
  ) => Promise<void>;
}

export const MissionsView: React.FC<MissionsViewProps> = ({
  state,
  onCreateMission,
  onMissionAction,
}) => {
  const [name, setName] = useState('Sector Sweep Alpha');
  const [scenarioId, setScenarioId] = useState<ScenarioId>(state.scenario.id);
  const [startX, setStartX] = useState(state.scenario.start.x);
  const [startY, setStartY] = useState(state.scenario.start.y);
  const [destX, setDestX] = useState(state.scenario.defaultDestination.x);
  const [destY, setDestY] = useState(state.scenario.defaultDestination.y);
  const [autoStart, setAutoStart] = useState(true);
  const [confirmAbort, setConfirmAbort] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreateMission({
      name,
      scenarioId,
      startX,
      startY,
      destX,
      destY,
      autoStart,
    });
  };

  const m = state.activeMission;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Create Mission Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-base font-semibold text-white">Create New Mission</h2>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">Mission Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-3 py-2 text-slate-200 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Disaster Scenario</label>
                <select
                  value={scenarioId}
                  onChange={(e) => {
                    const sid = e.target.value as ScenarioId;
                    setScenarioId(sid);
                    if (sid === 'earthquake') {
                      setStartX(1); setStartY(1); setDestX(21); setDestY(13);
                    } else if (sid === 'fire') {
                      setStartX(1); setStartY(14); setDestX(22); setDestY(2);
                    } else {
                      setStartX(1); setStartY(8); setDestX(22); setDestY(7);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-3 py-2 text-slate-200"
                >
                  <option value="earthquake">Earthquake</option>
                  <option value="fire">Fire-Affected Building</option>
                  <option value="flood">Flood-Affected Area</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Assigned Robot</label>
                <input
                  type="text"
                  disabled
                  value="AGNIX-R01"
                  className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-3 py-2 font-mono text-slate-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="block text-slate-400 mb-1">Start X</label>
                <input
                  type="number"
                  min={1}
                  max={22}
                  value={startX}
                  onChange={(e) => setStartX(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-2.5 py-2 font-mono text-slate-200"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Start Y</label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={startY}
                  onChange={(e) => setStartY(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-2.5 py-2 font-mono text-slate-200"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Dest X</label>
                <input
                  type="number"
                  min={1}
                  max={22}
                  value={destX}
                  onChange={(e) => setDestX(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-2.5 py-2 font-mono text-slate-200"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Dest Y</label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={destY}
                  onChange={(e) => setDestY(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-2.5 py-2 font-mono text-slate-200"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-slate-300 pt-1">
              <input
                type="checkbox"
                checked={autoStart}
                onChange={(e) => setAutoStart(e.target.checked)}
                className="rounded border-slate-700 bg-slate-900"
              />
              Immediately start simulation upon creation
            </label>
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
          >
            Deploy Mission
          </button>
        </form>

        {/* Active Mission Status & Controls */}
        <div className="xl:col-span-7 rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-white">{m.name}</h2>
              <p className="font-mono text-xs text-slate-400">
                {m.id} · Status: <span className="text-cyan-300">{m.status}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {m.status === 'Active' ? (
                <button
                  type="button"
                  onClick={() => onMissionAction(m.id, 'pause')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20"
                >
                  <Pause className="h-3.5 w-3.5" /> Pause
                </button>
              ) : (
                <button
                  type="button"
                  disabled={m.status === 'Completed' || m.status === 'Aborted'}
                  onClick={() => onMissionAction(m.id, m.status === 'Paused' ? 'resume' : 'start')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5" /> {m.status === 'Paused' ? 'Resume' : 'Start'}
                </button>
              )}

              <button
                type="button"
                disabled={m.status === 'Completed' || m.status === 'Aborted'}
                onClick={() => onMissionAction(m.id, 'complete')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40"
              >
                <CheckCircle className="h-3.5 w-3.5" /> Complete
              </button>

              <button
                type="button"
                disabled={m.status === 'Completed' || m.status === 'Aborted'}
                onClick={() => setConfirmAbort(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-40"
              >
                <XOctagon className="h-3.5 w-3.5" /> Abort
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
              <span className="text-slate-400">Explored Area</span>
              <p className="mt-1 font-mono text-lg font-semibold text-cyan-400">{m.exploredPct.toFixed(1)}%</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
              <span className="text-slate-400">Detections</span>
              <p className="mt-1 font-mono text-lg font-semibold text-white">
                {m.victimsDetected}V / {m.hazardsDetected}H
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
              <span className="text-slate-400">Duration</span>
              <p className="mt-1 font-mono text-lg font-semibold text-white">{formatDuration(m.durationSec)}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
              <span className="text-slate-400">Route</span>
              <p className="mt-1 font-mono text-sm font-semibold text-slate-200">
                ({m.startX},{m.startY}) → ({m.destX},{m.destY})
              </p>
            </div>
          </div>

          {/* Mission Timeline */}
          <div className="space-y-2">
            <h3 className="font-display text-xs font-semibold text-slate-300">Mission Timeline</h3>
            <div className="max-h-[220px] overflow-y-auto divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#080D17] px-4">
              {state.aiLogs.slice(0, 12).map((log) => (
                <div key={log.id} className="py-2.5 flex items-start justify-between gap-4 text-xs">
                  <div>
                    <span className="font-medium text-cyan-300">{log.layer}:</span>{' '}
                    <span className="text-slate-200">{log.decision}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 shrink-0">
                    {formatTime(log.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmAbort}
        title="Abort Active Mission"
        description="Aborting will immediately stop the robot and mark this mission as Aborted in the persistent SQLite mission history."
        confirmLabel="Abort Mission"
        destructive
        onCancel={() => setConfirmAbort(false)}
        onConfirm={() => {
          setConfirmAbort(false);
          onMissionAction(m.id, 'abort');
        }}
      />
    </div>
  );
};
