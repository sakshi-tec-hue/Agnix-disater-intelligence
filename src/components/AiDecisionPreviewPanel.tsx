import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  GitFork,
  Pause,
  Play,
  SkipForward,
  StepForward,
  XCircle,
} from 'lucide-react';
import type { DecisionPhaseIndex, RouteChangeEvent, SimulationStatePayload } from '../types.ts';
import { formatTime } from '../utils/api.ts';

interface AiDecisionPreviewPanelProps {
  state: SimulationStatePayload;
  onToggleStepMode: (enabled: boolean) => Promise<void>;
  onStepDecision: (granularity: 'phase' | 'move') => Promise<void>;
  onPauseSimulation: () => void;
  onResumeSimulation: () => void;
  onBlockNextStep?: () => Promise<void>;
}

export const AiDecisionPreviewPanel: React.FC<AiDecisionPreviewPanelProps> = ({
  state,
  onToggleStepMode,
  onStepDecision,
  onPauseSimulation,
  onResumeSimulation,
  onBlockNextStep,
}) => {
  const preview = state.decisionPreview;
  const routeChange: RouteChangeEvent | null = state.lastRouteChange;

  // Local animated walkthrough state when user previews the 5 phases on a paused frame
  const [animatingWalkthrough, setAnimatingWalkthrough] = useState(false);
  const [localPhase, setLocalPhase] = useState<DecisionPhaseIndex>(preview.phaseIndex);

  useEffect(() => {
    if (!animatingWalkthrough) {
      setLocalPhase(preview.phaseIndex);
    }
  }, [preview.phaseIndex, animatingWalkthrough]);

  // Subtle tick-synced phase progression during continuous running mode
  useEffect(() => {
    if (state.simStatus !== 'running' || animatingWalkthrough) return;
    let phase = 0;
    setLocalPhase(0);
    const stepMs = Math.max(70, Math.floor((state.settings.tickIntervalMs / state.simSpeed) / 5));
    const id = setInterval(() => {
      phase = (phase + 1) % 5;
      setLocalPhase(phase as DecisionPhaseIndex);
    }, stepMs);
    return () => clearInterval(id);
  }, [state.simStatus, state.tickCount, state.simSpeed, state.settings.tickIntervalMs, animatingWalkthrough]);

  const runWalkthroughAnimation = () => {
    if (animatingWalkthrough) return;
    setAnimatingWalkthrough(true);
    let idx = 0;
    setLocalPhase(0);
    const id = setInterval(() => {
      idx++;
      if (idx > 4) {
        clearInterval(id);
        setAnimatingWalkthrough(false);
        setLocalPhase(preview.phaseIndex);
        return;
      }
      setLocalPhase(idx as DecisionPhaseIndex);
    }, 520);
  };

  const activePhase = animatingWalkthrough
    ? localPhase
    : state.stepByStepMode
      ? preview.phaseIndex
      : state.simStatus === 'running'
        ? localPhase
        : preview.phaseIndex;

  const isCompletedOrBlocked =
    state.activeMission.status === 'Completed' ||
    state.activeMission.status === 'Aborted' ||
    preview.selectedAction.type === 'ARRIVED';

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-5">
      {/* Header + Mode & Step Controls */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-display text-base font-semibold text-white">
              AI Decision Preview & Explainable Reasoning
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Live pre-movement evaluation from A* pathfinding and simulated sensor observations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleStepMode(!state.stepByStepMode)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              state.stepByStepMode
                ? 'border-cyan-500/60 bg-cyan-500/20 text-cyan-300'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            Step-by-Step Mode: {state.stepByStepMode ? 'ON' : 'OFF'}
          </button>

          {state.simStatus === 'running' ? (
            <button
              type="button"
              onClick={onPauseSimulation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0"
            >
              <Pause className="h-3.5 w-3.5" />
              Pause & Inspect
            </button>
          ) : (
            <button
              type="button"
              disabled={isCompletedOrBlocked}
              onClick={onResumeSimulation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              Auto Run
            </button>
          )}
        </div>
      </div>

      {/* Step-by-Step & Phase Animation Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#080D17] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isCompletedOrBlocked || state.simStatus === 'running'}
            onClick={() => onStepDecision('phase')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <StepForward className="h-3.5 w-3.5" />
            {activePhase < 4 ? `Next Phase (${activePhase + 1}/5)` : 'Execute Move (5/5)'}
          </button>

          <button
            type="button"
            disabled={isCompletedOrBlocked || state.simStatus === 'running'}
            onClick={() => onStepDecision('move')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <SkipForward className="h-3.5 w-3.5" />
            Execute 1 Move
          </button>

          <button
            type="button"
            disabled={state.simStatus === 'running' || animatingWalkthrough}
            onClick={runWalkthroughAnimation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Eye className="h-3.5 w-3.5" />
            {animatingWalkthrough ? 'Animating...' : 'Animate 5 Phases'}
          </button>
        </div>

        {onBlockNextStep && preview.selectedAction.nextCoord && (
          <button
            type="button"
            onClick={onBlockNextStep}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 transition-colors whitespace-nowrap shrink-0"
            title="Places a rubble obstacle on the robot's selected next move to demonstrate live A* route recalculation"
          >
            <AlertCircle className="h-3.5 w-3.5" />
            Test Obstacle on Next Cell ({preview.selectedAction.nextCoord.x}, {preview.selectedAction.nextCoord.y})
          </button>
        )}
      </div>

      {/* 5-Stage Animated Decision Pipeline */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Decision Pipeline Stage</span>
          <span className="font-mono text-cyan-300">
            Phase {activePhase + 1} of 5 · {preview.phaseLabels[activePhase]}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-5">
          {preview.phaseLabels.map((label, idx) => {
            const isActive = idx === activePhase;
            const isPast = idx < activePhase;
            return (
              <div
                key={label}
                className={`rounded-lg border px-2.5 py-2 text-[11px] transition-all duration-200 ${
                  isActive
                    ? 'border-cyan-400 bg-cyan-500/15 text-white font-semibold'
                    : isPast
                      ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300'
                      : 'border-slate-800 bg-[#080D17] text-slate-500'
                }`}
              >
                <div className="font-mono text-[10px] opacity-80">0{idx + 1}</div>
                <div className="mt-0.5 leading-snug">{label}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Phase 1 & 2: Position, Simulated Sensor Observations & Detected Obstacles/Hazards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 text-xs">
        <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-200">1. Current Pose & Sensor Input</span>
            <span className="font-mono text-[10px] text-cyan-400">SIMULATED DATA</span>
          </div>
          <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
            <div>
              <span className="text-slate-500">Robot Pose:</span>{' '}
              <span className="text-white">
                ({preview.robotPos.x}, {preview.robotPos.y}) {preview.robotDirection}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Target:</span>{' '}
              <span className="text-teal-300">
                {preview.destination ? `(${preview.destination.x}, ${preview.destination.y})` : 'None'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Front Clear:</span>{' '}
              <span className="text-slate-200">{preview.observations.frontClearanceM.toFixed(1)}m</span>
            </div>
            <div>
              <span className="text-slate-500">Temp / Gas:</span>{' '}
              <span className="text-slate-200">
                {preview.observations.temperatureC.toFixed(1)}°C / {preview.observations.gasPpm}ppm
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3.5 space-y-1.5">
          <div className="font-semibold text-slate-200">2. Nearby Obstacles & Hazards</div>
          <p className="text-[11px] text-slate-300">
            <span className="text-slate-500">Blocked Adjacent:</span>{' '}
            {preview.observations.nearbyObstacles.length > 0
              ? preview.observations.nearbyObstacles.join(' · ')
              : 'None immediately adjacent'}
          </p>
          <p className="text-[11px] text-amber-300/90">
            <span className="text-slate-500">Hazards in Range:</span>{' '}
            {preview.observations.nearbyHazards.length > 0
              ? preview.observations.nearbyHazards.join(' · ')
              : 'None within perception radius'}
          </p>
          {preview.observations.nearbyVictims.length > 0 && (
            <p className="text-[11px] text-emerald-300">
              <span className="text-slate-500">Sim Victims:</span>{' '}
              {preview.observations.nearbyVictims.join(' · ')}
            </p>
          )}
        </div>
      </div>

      {/* Phase 3: Candidate Directions (Allowed vs Rejected + Reason) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-200">
            3. Available Next Actions & Acceptance / Rejection Reasons
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            {preview.candidates.filter((c) => c.allowed).length} allowed ·{' '}
            {preview.candidates.filter((c) => !c.allowed).length} rejected
          </span>
        </div>

        <div className="space-y-2">
          {preview.candidates.map((cand) => {
            const statusText = cand.selected
              ? 'SELECTED'
              : cand.allowed
                ? 'ALLOWED'
                : 'REJECTED';

            return (
              <div
                key={cand.direction}
                className={`rounded-lg border px-3.5 py-2.5 text-xs transition-colors ${
                  cand.selected
                    ? 'border-emerald-500/50 bg-emerald-500/10'
                    : cand.allowed
                      ? 'border-slate-800 bg-[#080D17]'
                      : 'border-red-500/25 bg-red-500/5'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {cand.selected ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                    ) : cand.allowed ? (
                      <ArrowRight className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 text-red-400 shrink-0" />
                    )}
                    <span className="font-semibold text-white">{cand.label}</span>
                    <span className="font-mono text-slate-400">
                      → ({cand.target.x}, {cand.target.y})
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 uppercase">
                      [{cand.cellType}]
                    </span>
                  </div>

                  <div className="flex items-center gap-3 font-mono text-[11px]">
                    {cand.totalEstimatedCost !== null && (
                      <span className="text-slate-400">
                        f={cand.totalEstimatedCost} (g:{cand.stepCost} + h:{cand.heuristicToGoal})
                      </span>
                    )}
                    <span
                      className={`font-semibold ${
                        cand.selected
                          ? 'text-emerald-300'
                          : cand.allowed
                            ? 'text-cyan-300'
                            : 'text-red-400'
                      }`}
                    >
                      {statusText}
                    </span>
                  </div>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">{cand.reason}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Phase 4 & 5: Selected Action Summary & A* Route Waypoints */}
      <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-3.5 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-cyan-300">
            4. Selected Action:{' '}
            {preview.selectedAction.type === 'MOVE' && preview.selectedAction.nextCoord
              ? `Move ${preview.selectedAction.direction} to (${preview.selectedAction.nextCoord.x}, ${preview.selectedAction.nextCoord.y})`
              : preview.selectedAction.type}
          </span>
          <span className="font-mono text-[11px] text-slate-300">
            Planner: {preview.selectedAction.algorithmUsed} · {preview.selectedAction.routeLengthSteps} steps remaining
          </span>
        </div>
        <p className="text-slate-100 leading-relaxed">{preview.selectedAction.simpleReason}</p>

        {preview.selectedAction.routeWaypoints.length > 0 && (
          <div className="pt-1.5 border-t border-cyan-500/20">
            <span className="text-[11px] text-cyan-200/80 block mb-1">A* Selected Route Waypoints:</span>
            <div className="font-mono text-[11px] text-slate-200 leading-relaxed break-words">
              {preview.selectedAction.routeWaypoints
                .slice(0, 14)
                .map((pt) => `(${pt.x},${pt.y})`)
                .join(' → ')}
              {preview.selectedAction.routeWaypoints.length > 14 &&
                ` → ... → (${preview.selectedAction.routeWaypoints[preview.selectedAction.routeWaypoints.length - 1].x},${preview.selectedAction.routeWaypoints[preview.selectedAction.routeWaypoints.length - 1].y})`}
            </div>
          </div>
        )}
      </div>

      {/* Route Recalculation Diff Card (Requirement 9) */}
      {routeChange && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-amber-300">
              <GitFork className="h-4 w-4" />
              <span>Route Recalculated ({routeChange.trigger})</span>
            </div>
            <span className="font-mono text-[11px] text-amber-200/80">
              {formatTime(routeChange.timestamp)} · {routeChange.previousSteps} → {routeChange.newSteps} steps
            </span>
          </div>
          <p className="text-slate-200 leading-relaxed">{routeChange.reason}</p>
          <p className="text-[11px] text-amber-200/80">
            Previous obstructed trajectory is shown as an amber dashed line on the map; the new A* route is shown in cyan.
          </p>
        </div>
      )}
    </div>
  );
};
