import React, { useEffect, useState } from 'react';
import { History, Search, X } from 'lucide-react';
import type {
  AlertRecord,
  ExplainableDecisionLog,
  HazardRecord,
  MissionRecord,
  MissionStatus,
  PerformanceSummary,
  VictimRecord,
} from '../types.ts';
import { apiGet, formatDuration, formatTime } from '../utils/api.ts';

interface HistoryViewProps {
  activeMissionId: string;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ activeMissionId }) => {
  const [missions, setMissions] = useState<MissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | MissionStatus>('ALL');
  const [selectedMission, setSelectedMission] = useState<MissionRecord | null>(null);
  const [details, setDetails] = useState<{
    logs: ExplainableDecisionLog[];
    victims: VictimRecord[];
    hazards: HazardRecord[];
    alerts: AlertRecord[];
    performance: PerformanceSummary | null;
  } | null>(null);

  useEffect(() => {
    setLoading(true);
    apiGet<{ missions: MissionRecord[] }>('/api/missions')
      .then((res) => setMissions(res.missions))
      .finally(() => setLoading(false));
  }, [activeMissionId]);

  const inspectMission = async (m: MissionRecord) => {
    setSelectedMission(m);
    const data = await apiGet<typeof details>(`/api/missions/${m.id}`);
    setDetails(data);
  };

  const filtered = missions.filter((m) => {
    if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.scenarioId.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D1422] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <History className="h-4 w-4 text-cyan-400" />
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Persistent Mission History (SQLite)
            </h2>
            <p className="text-xs text-slate-400">
              Browse archived and active simulation missions stored in agnix.db
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search missions..."
              className="rounded-lg border border-slate-800 bg-[#080D17] py-1.5 pl-9 pr-3 text-xs text-slate-200 focus:border-cyan-500 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | MissionStatus)}
            className="rounded-lg border border-slate-800 bg-[#080D17] px-3 py-1.5 text-xs text-slate-200"
          >
            <option value="ALL">All Statuses</option>
            <option value="Ready">Ready</option>
            <option value="Active">Active</option>
            <option value="Paused">Paused</option>
            <option value="Completed">Completed</option>
            <option value="Aborted">Aborted</option>
          </select>
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5">
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-400">Loading mission archive...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500">
            No missions match your current filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4 font-medium">Mission ID</th>
                  <th className="py-2 pr-4 font-medium">Name</th>
                  <th className="py-2 pr-4 font-medium">Scenario</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 pr-4 font-medium text-right">Explored</th>
                  <th className="py-2 pr-4 font-medium text-right">Duration</th>
                  <th className="py-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-800/25">
                    <td className="py-2.5 pr-4 font-mono text-cyan-300">{m.id}</td>
                    <td className="py-2.5 pr-4 font-medium text-slate-200">{m.name}</td>
                    <td className="py-2.5 pr-4 capitalize text-slate-300">{m.scenarioId}</td>
                    <td className="py-2.5 pr-4 font-mono text-slate-200">{m.status}</td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-200">
                      {m.exploredPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono text-slate-300">
                      {formatDuration(m.durationSec)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => inspectMission(m)}
                        className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-cyan-300 hover:bg-slate-800"
                      >
                        Inspect Record
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inspection Modal */}
      {selectedMission && details && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-800 bg-[#0D1422] p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-base font-semibold text-white">{selectedMission.name}</h3>
                <p className="font-mono text-xs text-slate-400">
                  {selectedMission.id} · {selectedMission.scenarioId} · {selectedMission.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedMission(null);
                  setDetails(null);
                }}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {details.performance && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
                  <span className="text-slate-400">Path Steps</span>
                  <p className="mt-1 font-mono font-semibold text-white">
                    {details.performance.pathLengthSteps}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
                  <span className="text-slate-400">Obstacles</span>
                  <p className="mt-1 font-mono font-semibold text-white">
                    {details.performance.obstaclesEncountered}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
                  <span className="text-slate-400">Victims Found</span>
                  <p className="mt-1 font-mono font-semibold text-emerald-400">
                    {details.performance.victimsDetectedCount}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
                  <span className="text-slate-400">Hazards Found</span>
                  <p className="mt-1 font-mono font-semibold text-amber-400">
                    {details.performance.hazardsDetectedCount}
                  </p>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="font-display text-xs font-semibold text-slate-300">
                Saved Decision Logs ({details.logs.length})
              </h4>
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-800 rounded-lg border border-slate-800 bg-[#080D17] px-3">
                {details.logs.map((l) => (
                  <div key={l.id} className="py-2 text-xs">
                    <div className="flex justify-between text-slate-400">
                      <span className="font-semibold text-cyan-300">{l.layer}</span>
                      <span className="font-mono">{formatTime(l.timestamp)}</span>
                    </div>
                    <p className="mt-0.5 text-slate-200">{l.decision}</p>
                    <p className="text-slate-400">{l.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
