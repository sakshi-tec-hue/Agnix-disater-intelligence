import React, { useState } from 'react';
import { Brain, Cpu, GitBranch, RefreshCw } from 'lucide-react';
import type { SimulationSpeed, SimulationStatePayload } from '../types.ts';
import { formatTime } from '../utils/api.ts';
import { AiDecisionPreviewPanel } from './AiDecisionPreviewPanel.tsx';

interface AiIntelligenceViewProps {
  state: SimulationStatePayload;
  onCompareAlgorithms: () => Promise<void>;
  onToggleStepMode: (enabled: boolean) => Promise<void>;
  onStepDecision: (granularity: 'phase' | 'move') => Promise<void>;
  onControl: (action: 'start' | 'pause' | 'resume' | 'stop' | 'reset', speed?: SimulationSpeed) => void;
}

export const AiIntelligenceView: React.FC<AiIntelligenceViewProps> = ({
  state,
  onCompareAlgorithms,
  onToggleStepMode,
  onStepDecision,
  onControl,
}) => {
  const [layerFilter, setLayerFilter] = useState<'ALL' | 'Perception' | 'Decision' | 'Planning' | 'Safety' | 'Operator'>('ALL');
  const [comparing, setComparing] = useState(false);

  const filteredLogs = state.aiLogs.filter((l) =>
    layerFilter === 'ALL' ? true : l.layer === layerFilter,
  );

  const handleBenchmark = async () => {
    setComparing(true);
    try {
      await onCompareAlgorithms();
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Live AI Decision Preview & Step-by-Step Inspection */}
      <AiDecisionPreviewPanel
        state={state}
        onToggleStepMode={onToggleStepMode}
        onStepDecision={onStepDecision}
        onPauseSimulation={() => onControl('pause')}
        onResumeSimulation={() =>
          onControl(state.simStatus === 'paused' ? 'resume' : 'start')
        }
      />

      {/* Hybrid Intelligent-Agent Architecture Layer Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-sm font-semibold text-white">A. Perception Layer</h2>
          </div>
          <p className="text-xs text-slate-400">
            Aggregates virtual LiDAR clearances, thermal & gas sensor gradients, 5×5 local grid cells, and robot coordinates.
          </p>
          <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#080D17] p-3 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Pose</span>
              <span className="text-white">({state.robot.x}, {state.robot.y}) · {state.robot.direction}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Front Ray</span>
              <span className="text-cyan-300">{state.sensors.distanceFront.toFixed(2)} m</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Env State</span>
              <span className="text-amber-300">{state.sensors.envCondition}</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-teal-400" />
            <h2 className="font-display text-sm font-semibold text-white">B. Decision-Making Layer</h2>
          </div>
          <p className="text-xs text-slate-400">
            Hybrid reactive safety rules + goal-directed planner selecting avoidance, rerouting, detection logging, or operator assistance.
          </p>
          <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#080D17] p-3 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Authority</span>
              <span className="text-white uppercase">{state.robot.mode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Active Action</span>
              <span className="text-cyan-300 truncate max-w-[170px]">{state.robot.currentTask}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Hazard Penalty</span>
              <span className="text-slate-200">+{state.settings.hazardAvoidanceWeight} cost/cell</span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-amber-400" />
            <h2 className="font-display text-sm font-semibold text-white">C. Planning Layer (A*)</h2>
          </div>
          <p className="text-xs text-slate-400">
            Evaluates Manhattan-heuristic A* against BFS and Dijkstra on the current partially observable disaster grid.
          </p>
          <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#080D17] p-3 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Planned Steps</span>
              <span className="text-white">{Math.max(0, state.robot.plannedPath.length - 1)} steps</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Reroutes Triggered</span>
              <span className="text-amber-300">{state.performance.alternativePathsSelected}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Obstacles Avoided</span>
              <span className="text-slate-200">{state.performance.obstaclesEncountered}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Pathfinding Performance Comparison: A* vs Dijkstra vs BFS */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Pathfinding Benchmark: A* vs Dijkstra vs BFS
            </h3>
            <p className="text-xs text-slate-400">
              Live execution from robot position ({state.robot.x}, {state.robot.y}) to target (
              {state.robot.destination?.x ?? '—'}, {state.robot.destination?.y ?? '—'})
            </p>
          </div>
          <button
            type="button"
            disabled={comparing}
            onClick={handleBenchmark}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${comparing ? 'animate-spin' : ''}`} />
            Re-Run Benchmark
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-4 font-medium">Algorithm</th>
                <th className="py-2 pr-4 font-medium">Route Found</th>
                <th className="py-2 pr-4 font-medium text-right">Path Steps</th>
                <th className="py-2 pr-4 font-medium text-right">Nodes Expanded</th>
                <th className="py-2 pr-4 font-medium text-right">Weighted Cost</th>
                <th className="py-2 font-medium text-right">Execution Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono">
              {state.pathComparison.map((row) => (
                <tr key={row.algorithm} className="hover:bg-slate-800/25">
                  <td className="py-2.5 pr-4 font-semibold text-cyan-300">{row.algorithm}</td>
                  <td className="py-2.5 pr-4 text-slate-200">{row.found ? 'Yes' : 'Blocked'}</td>
                  <td className="py-2.5 pr-4 text-right text-white">{row.pathLength}</td>
                  <td className="py-2.5 pr-4 text-right text-amber-300">{row.nodesExpanded}</td>
                  <td className="py-2.5 pr-4 text-right text-slate-200">{row.totalCost}</td>
                  <td className="py-2.5 text-right text-slate-300">{row.executionMs.toFixed(3)} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Explainable AI (XAI) Activity Log */}
      <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Explainable AI (XAI) Decision Log
            </h3>
            <p className="text-xs text-slate-400">
              Every autonomous and safety-critical decision explicitly records Observation, Condition, Decision, and Reason.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#080D17] p-1">
            {(['ALL', 'Perception', 'Decision', 'Planning', 'Safety', 'Operator'] as const).map((ly) => (
              <button
                key={ly}
                type="button"
                onClick={() => setLayerFilter(ly)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  layerFilter === ly ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
                }`}
              >
                {ly}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
          {filteredLogs.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No XAI decision logs for this filter yet.</p>
          ) : (
            filteredLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-lg border border-slate-800 bg-[#080D17] p-4 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-cyan-400">{log.layer} Layer</span>
                    <span className="text-slate-600">·</span>
                    <span className="font-mono text-slate-400">Pose ({log.robotX}, {log.robotY})</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">{formatTime(log.timestamp)}</span>
                </div>

                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  <div>
                    <span className="text-slate-400">Observation:</span>{' '}
                    <span className="text-slate-200">{log.observation}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Condition:</span>{' '}
                    <span className="text-slate-200">{log.condition}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Decision:</span>{' '}
                    <span className="text-emerald-300 font-medium">{log.decision}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Reason:</span>{' '}
                    <span className="text-slate-300">{log.reason}</span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
