import React, { useMemo, useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import type { HazardRecord, HazardSeverity, SimulationStatePayload } from '../types.ts';
import { formatTime } from '../utils/api.ts';

interface HazardMonitoringViewProps {
  state: SimulationStatePayload;
  onUpdateHazard: (id: string, status?: 'Active' | 'Monitoring' | 'Reviewed', notes?: string) => void;
}

export const HazardMonitoringView: React.FC<HazardMonitoringViewProps> = ({
  state,
  onUpdateHazard,
}) => {
  const [sevFilter, setSevFilter] = useState<'ALL' | HazardSeverity>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');

  const visibleHazards = useMemo(() => {
    return state.hazards.filter((h) => (sevFilter === 'ALL' ? true : h.severity === sevFilter));
  }, [state.hazards, sevFilter]);

  const selectedHazard: HazardRecord | null =
    state.hazards.find((h) => h.id === selectedId) ?? visibleHazards[0] ?? null;

  const sevTone = (sev: HazardSeverity) =>
    sev === 'High'
      ? 'text-red-400'
      : sev === 'Medium'
        ? 'text-amber-400'
        : 'text-cyan-400';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D1422] px-5 py-4">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Hazard Monitoring & Exclusion Zones (Simulated)
          </h2>
          <p className="text-xs text-slate-400">
            Tracks simulated high-temperature zones, gas leaks, structural blockages, and restricted areas.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#080D17] p-1">
          {(['ALL', 'High', 'Medium', 'Low'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setSevFilter(sev)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                sevFilter === sev ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-7 rounded-xl border border-slate-800 bg-[#0D1422] p-5">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 font-medium">Severity</th>
                  <th className="py-2 pr-3 font-medium">Location</th>
                  <th className="py-2 pr-3 font-medium">Discovered</th>
                  <th className="py-2 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {visibleHazards.map((h) => (
                  <tr
                    key={h.id}
                    onClick={() => {
                      setSelectedId(h.id);
                      setNotesDraft(h.notes);
                    }}
                    className={`cursor-pointer transition-colors ${
                      selectedHazard?.id === h.id ? 'bg-cyan-500/10' : 'hover:bg-slate-800/30'
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-medium text-slate-200">{h.category}</td>
                    <td className={`py-2.5 pr-3 font-semibold ${sevTone(h.severity)}`}>
                      {h.severity === 'High' ? '▲ ' : '● '}
                      {h.severity}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">({h.x}, {h.y})</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-400">
                      {h.detected ? formatTime(h.detectedAt) : 'Unscanned'}
                    </td>
                    <td className="py-2.5 text-slate-300">{h.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="xl:col-span-5 rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-400" />
            <h3 className="font-display text-sm font-semibold text-white">Hazard Inspection & Precaution</h3>
          </div>

          {!selectedHazard ? (
            <p className="text-xs text-slate-500 py-8 text-center">Select a hazard row to inspect.</p>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
                  <span className="text-slate-400">Category</span>
                  <p className="mt-1 font-semibold text-white">{selectedHazard.category}</p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
                  <span className="text-slate-400">Severity & State</span>
                  <p className={`mt-1 font-semibold ${sevTone(selectedHazard.severity)}`}>
                    {selectedHazard.severity} · {selectedHazard.detected ? 'Detected' : 'Simulated Grid Only'}
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
                <span className="text-slate-400">Recommended Precaution</span>
                <p className="mt-1 text-slate-200 leading-relaxed">{selectedHazard.precaution}</p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-slate-400">Inspection Notes</label>
                <textarea
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Document mitigation or containment notes..."
                  className="w-full rounded-lg border border-slate-800 bg-[#080D17] p-2.5 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateHazard(selectedHazard.id, 'Reviewed', notesDraft)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Mark as Reviewed
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateHazard(selectedHazard.id, 'Monitoring', notesDraft)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  Set Monitoring
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
