import React, { useState } from 'react';
import { Check, Database, Save, Settings as SettingsIcon } from 'lucide-react';
import type { SimulationSettings, SimulationStatePayload } from '../types.ts';
import { ConfirmModal } from './ConfirmModal.tsx';

interface SettingsViewProps {
  state: SimulationStatePayload;
  onSaveSettings: (partial: Partial<SimulationSettings>) => Promise<void>;
  onResetDatabase: () => Promise<void>;
}

const VERIFICATION_ITEMS = [
  'Robot movement (autonomous A* & manual drive)',
  'Collision prevention (wall, rubble, building, water)',
  'Dynamic obstacle avoidance & rerouting',
  'A* vs BFS vs Dijkstra live comparison',
  'Simulated victim detection & status workflow',
  'Configurable hazard detection & review',
  'Logical environmental sensor coupling',
  'Manual & autonomous mode switching + Emergency STOP',
  'Simulation start / pause / resume / stop / speed scaling',
  'Mission creation, completion & SQLite persistence',
  'Real-time alert generation & acknowledgement',
  'PDF & CSV report export from live records',
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  state,
  onSaveSettings,
  onResetDatabase,
}) => {
  const [form, setForm] = useState<SimulationSettings>(state.settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmDbReset, setConfirmDbReset] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(form);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-7 rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SettingsIcon className="h-4 w-4 text-cyan-400" />
              <h2 className="font-display text-base font-semibold text-white">
                Simulation & Safety Parameters
              </h2>
            </div>
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
                <Check className="h-3.5 w-3.5" /> Saved to SQLite
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">Operator Name</label>
              <input
                type="text"
                value={form.operatorName}
                onChange={(e) => setForm({ ...form, operatorName: e.target.value })}
                className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-3 py-2 text-slate-200"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Operator Role</label>
              <input
                type="text"
                value={form.operatorRole}
                onChange={(e) => setForm({ ...form, operatorRole: e.target.value })}
                className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-3 py-2 text-slate-200"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Base Tick Interval (ms)</label>
              <input
                type="number"
                min={200}
                max={2000}
                step={50}
                value={form.tickIntervalMs}
                onChange={(e) => setForm({ ...form, tickIntervalMs: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-3 py-2 font-mono text-slate-200"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Battery Drain / Step (%)</label>
              <input
                type="number"
                min={0.05}
                max={2.5}
                step={0.05}
                value={form.batteryDrainPerMove}
                onChange={(e) => setForm({ ...form, batteryDrainPerMove: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-3 py-2 font-mono text-slate-200"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Temperature Warning (°C)</label>
              <input
                type="number"
                min={35}
                max={120}
                value={form.tempWarningC}
                onChange={(e) => setForm({ ...form, tempWarningC: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-3 py-2 font-mono text-slate-200"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Gas Warning Threshold (ppm)</label>
              <input
                type="number"
                min={40}
                max={400}
                value={form.gasWarningPpm}
                onChange={(e) => setForm({ ...form, gasWarningPpm: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-3 py-2 font-mono text-slate-200"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Low Battery Alert (%)</label>
              <input
                type="number"
                min={5}
                max={50}
                value={form.lowBatteryThreshold}
                onChange={(e) => setForm({ ...form, lowBatteryThreshold: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-3 py-2 font-mono text-slate-200"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">A* Hazard Penalty Weight</label>
              <input
                type="number"
                min={0}
                max={20}
                value={form.hazardAvoidanceWeight}
                onChange={(e) => setForm({ ...form, hazardAvoidanceWeight: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-800 bg-[#080D17] px-3 py-2 font-mono text-slate-200"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => setConfirmDbReset(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20 transition-colors"
            >
              <Database className="h-3.5 w-3.5" />
              Reset SQLite History
            </button>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors"
            >
              <Save className="h-3.5 w-3.5" />
              Save Settings
            </button>
          </div>
        </form>

        {/* System Architecture & Verification Checklist */}
        <div className="xl:col-span-5 rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-4">
          <h3 className="font-display text-base font-semibold text-white">
            System Scope & Verification Matrix
          </h3>
          <p className="text-xs leading-relaxed text-slate-400">
            AgniX is a software-only disaster management and autonomous rescue robotics simulation created by 5th-semester Computer Science & Engineering students. All sensors, detections, and kinematics run inside the decoupled backend simulation engine.
          </p>

          <div className="space-y-2 text-xs">
            {VERIFICATION_ITEMS.map((item) => (
              <div
                key={item}
                className="flex items-center gap-2.5 rounded-lg border border-slate-800/80 bg-[#080D17] px-3 py-2 text-slate-200"
              >
                <span className="text-emerald-400 font-mono">✓</span>
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmDbReset}
        title="Reset Persistent Database"
        description="This will permanently clear all saved missions, sensor history, alerts, and logs in agnix.db and start a fresh Earthquake reconnaissance mission."
        confirmLabel="Reset Database"
        destructive
        onCancel={() => setConfirmDbReset(false)}
        onConfirm={async () => {
          setConfirmDbReset(false);
          await onResetDatabase();
        }}
      />
    </div>
  );
};
