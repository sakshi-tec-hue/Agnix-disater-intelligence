import React from 'react';
import { BarChart3, Download, FileText } from 'lucide-react';
import type { SimulationStatePayload } from '../types.ts';
import { exportMissionCsv, exportMissionPdf, formatDuration } from '../utils/api.ts';

interface AnalyticsViewProps {
  state: SimulationStatePayload;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ state }) => {
  const perf = state.performance;
  const history = state.sensorHistory.slice(-30);

  const batteryPts = history
    .map((h, i) => {
      const x = history.length > 1 ? (i / (history.length - 1)) * 340 : 170;
      const y = 86 - (h.batteryPct / 100) * 72;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const maxNodes = Math.max(10, ...state.pathComparison.map((p) => p.nodesExpanded));

  const hazardCounts = {
    High: state.hazards.filter((h) => h.detected && h.severity === 'High').length,
    Medium: state.hazards.filter((h) => h.detected && h.severity === 'Medium').length,
    Low: state.hazards.filter((h) => h.detected && h.severity === 'Low').length,
  };

  const metrics = [
    { label: 'Total Exploration Time', value: formatDuration(perf.totalExplorationTimeSec) },
    { label: 'Path Length (Steps)', value: `${perf.pathLengthSteps} steps` },
    { label: 'Obstacles Encountered', value: String(perf.obstaclesEncountered) },
    { label: 'Explored Cells', value: `${perf.exploredCellsCount} / ${perf.totalPassableCells}` },
    { label: 'Victims Detected (Sim)', value: String(perf.victimsDetectedCount) },
    { label: 'Alternative Paths Selected', value: String(perf.alternativePathsSelected) },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D1422] px-5 py-4">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Mission Analytics & Exportable Reports
          </h2>
          <p className="text-xs text-slate-400">
            All metrics and charts are computed directly from live simulation & SQLite persistence records.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => exportMissionCsv(state)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => exportMissionPdf(state)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5" />
            Export PDF
          </button>
        </div>
      </div>

      {/* 6 Performance Metrics */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {metrics.map((m) => (
          <div key={m.label} className="rounded-xl border border-slate-800 bg-[#0D1422] p-4">
            <span className="text-xs text-slate-400">{m.label}</span>
            <p className="mt-2 font-mono text-xl font-semibold text-white tabular-nums">{m.value}</p>
          </div>
        ))}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Battery Consumption Curve */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">
              Battery Consumption Curve (Simulated)
            </h3>
            <span className="font-mono text-xs text-emerald-400">
              {state.robot.battery.toFixed(1)}% remaining
            </span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
            <svg viewBox="0 0 340 96" className="w-full h-32">
              <line x1="0" y1="24" x2="340" y2="24" stroke="#1E293B" strokeDasharray="3 3" />
              <line x1="0" y1="60" x2="340" y2="60" stroke="#1E293B" strokeDasharray="3 3" />
              {history.length > 1 && (
                <polyline fill="none" stroke="#10B981" strokeWidth="2.2" points={batteryPts} />
              )}
            </svg>
          </div>
        </div>

        {/* Pathfinding Nodes Expanded Comparison */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">
              Pathfinding Search Efficiency (Nodes Expanded)
            </h3>
            <BarChart3 className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="space-y-3 pt-1">
            {state.pathComparison.map((alg) => (
              <div key={alg.algorithm} className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="font-mono font-medium text-slate-200">{alg.algorithm}</span>
                  <span className="font-mono text-slate-400">
                    {alg.nodesExpanded} nodes · {alg.pathLength} steps · {alg.executionMs.toFixed(2)}ms
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full ${
                      alg.algorithm === 'A*'
                        ? 'bg-cyan-400'
                        : alg.algorithm === 'Dijkstra'
                          ? 'bg-amber-400'
                          : 'bg-teal-400'
                    }`}
                    style={{ width: `${Math.max(4, (alg.nodesExpanded / maxNodes) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Exploration & Mission Completion Breakdown */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-white">
            Area Exploration & Victim Discovery Progress
          </h3>
          <div className="space-y-4 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300">Sector Passable Area Explored</span>
                <span className="font-mono text-cyan-300">{state.activeMission.exploredPct.toFixed(1)}%</span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-cyan-500"
                  style={{ width: `${state.activeMission.exploredPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300">Simulated Victims Discovered</span>
                <span className="font-mono text-emerald-300">
                  {perf.victimsDetectedCount} / {state.victims.length}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-emerald-500"
                  style={{
                    width: `${state.victims.length ? (perf.victimsDetectedCount / state.victims.length) * 100 : 0}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Hazards Identified by Severity */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-4">
          <h3 className="font-display text-sm font-semibold text-white">
            Detected Hazards by Severity
          </h3>
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
              <span className="text-red-400 font-semibold">▲ High</span>
              <p className="mt-2 font-mono text-2xl font-bold text-white">{hazardCounts.High}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
              <span className="text-amber-400 font-semibold">● Medium</span>
              <p className="mt-2 font-mono text-2xl font-bold text-white">{hazardCounts.Medium}</p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
              <span className="text-cyan-400 font-semibold">● Low</span>
              <p className="mt-2 font-mono text-2xl font-bold text-white">{hazardCounts.Low}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
