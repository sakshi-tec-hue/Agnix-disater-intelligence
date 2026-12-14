import React, { useState } from 'react';
import { Pause, Play, RotateCcw, Square } from 'lucide-react';
import type {
  HazardCategory,
  HazardSeverity,
  SimulationSpeed,
  SimulationStatePayload,
} from '../types.ts';
import { formatDuration } from '../utils/api.ts';
import { AiDecisionPreviewPanel } from './AiDecisionPreviewPanel.tsx';
import { ConfirmModal } from './ConfirmModal.tsx';
import { DisasterGridCanvas } from './DisasterGridCanvas.tsx';
import { VirtualCameraView } from './VirtualCameraView.tsx';

interface LiveOperationsViewProps {
  state: SimulationStatePayload;
  onControl: (action: 'start' | 'pause' | 'resume' | 'stop' | 'reset', speed?: SimulationSpeed) => void;
  onSetDestination: (x: number, y: number) => void;
  onToggleStepMode: (enabled: boolean) => Promise<void>;
  onStepDecision: (granularity: 'phase' | 'move') => Promise<void>;
  onEditCell: (
    x: number,
    y: number,
    tool: 'obstacle' | 'victim' | 'hazard' | 'clear',
    hazardCategory?: HazardCategory,
    hazardSeverity?: HazardSeverity,
  ) => Promise<void>;
}

export const LiveOperationsView: React.FC<LiveOperationsViewProps> = ({
  state,
  onControl,
  onSetDestination,
  onToggleStepMode,
  onStepDecision,
  onEditCell,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const detectedVictims = state.victims.filter((v) => v.detected);
  const detectedHazards = state.hazards.filter((h) => h.detected);

  const handleTestObstacle = async () => {
    const nextCoord = state.decisionPreview.selectedAction.nextCoord;
    if (!nextCoord) return;
    await onEditCell(nextCoord.x, nextCoord.y, 'obstacle');
  };

  return (
    <div className="space-y-5">
      {/* Simulation Control Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D1422] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={state.simStatus === 'running'}
            onClick={() => onControl(state.simStatus === 'paused' ? 'resume' : 'start')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            {state.simStatus === 'paused' ? 'Resume' : 'Start Simulation'}
          </button>

          <button
            type="button"
            disabled={state.simStatus !== 'running'}
            onClick={() => onControl('pause')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Pause className="h-3.5 w-3.5" />
            Pause & Inspect
          </button>

          <button
            type="button"
            disabled={state.simStatus === 'idle' || state.simStatus === 'stopped'}
            onClick={() => onControl('stop')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Square className="h-3.5 w-3.5" />
            Stop
          </button>

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        </div>

        {/* Speed Selector */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400">Simulation Speed</span>
          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#080D17] p-1">
            {([0.5, 1, 2, 4] as SimulationSpeed[]).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => onControl(state.simStatus === 'running' ? 'resume' : 'pause', spd)}
                className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.simSpeed === spd
                    ? 'bg-cyan-500/20 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Split: Simulation Viewport + AI Decision Preview Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Tactical Map + Camera + Sensor Overlay */}
        <div className="xl:col-span-7 space-y-5">
          <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-white">
                  Live Simulation Viewport · {state.scenario.name}
                </h2>
                <p className="text-xs text-slate-400">
                  Click any passable cell to update robot target · Green arrow highlights AI selected next move
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400">
                Tick #{state.tickCount} · Elapsed {formatDuration(state.activeMission.durationSec)}
              </span>
            </div>

            <DisasterGridCanvas
              grid={state.grid}
              gridWidth={state.gridWidth}
              gridHeight={state.gridHeight}
              robot={state.robot}
              victims={state.victims}
              hazards={state.hazards}
              decisionPreview={state.decisionPreview}
              previousPath={state.lastRouteChange?.previousPath}
              heightClass="h-[460px]"
              onCellClick={(coord) => onSetDestination(coord.x, coord.y)}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
              <div className="flex flex-wrap items-center gap-4">
                <span className="text-emerald-400">→ Selected Next Move</span>
                <span className="text-cyan-400">--- Active A* Route</span>
                {state.lastRouteChange && (
                  <span className="text-amber-400">--- Previous Route (Changed)</span>
                )}
                <span className="text-red-400">□ Blocked Cell</span>
              </div>
              <span className="font-mono text-slate-300">
                {state.robot.navigationStatus}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Virtual Camera View */}
            <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-white">Virtual Robot Camera</h3>
                <span className="font-mono text-[11px] text-cyan-400">SIMULATED FEED</span>
              </div>
              <VirtualCameraView
                grid={state.grid}
                gridWidth={state.gridWidth}
                gridHeight={state.gridHeight}
                robot={state.robot}
                sensors={state.sensors}
                victims={state.victims}
                hazards={state.hazards}
              />
            </div>

            {/* Live Environmental & Detection Overlay */}
            <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-white">
                  Simulated Sensors & Detections
                </h3>
                <span className="font-mono text-[11px] text-slate-400">
                  {state.sensors.envCondition}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg border border-slate-800 bg-[#080D17] p-2.5">
                  <span className="text-slate-400">Temp (Sim)</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-white">
                    {state.sensors.temperatureC.toFixed(1)} °C
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080D17] p-2.5">
                  <span className="text-slate-400">Gas (Sim)</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-white">
                    {state.sensors.gasPpm} ppm
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080D17] p-2.5">
                  <span className="text-slate-400">Battery (Sim)</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-emerald-400">
                    {state.robot.battery.toFixed(1)}%
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#080D17] p-2.5">
                  <span className="text-slate-400">Explored</span>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-cyan-400">
                    {state.activeMission.exploredPct.toFixed(1)}%
                  </p>
                </div>
              </div>

              <div className="max-h-[96px] overflow-y-auto space-y-1.5 text-xs">
                {detectedVictims.length === 0 && detectedHazards.length === 0 ? (
                  <p className="text-slate-500 py-1">No detections within scanned cells yet.</p>
                ) : (
                  <>
                    {detectedVictims.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between rounded border border-slate-800 bg-[#080D17] px-2.5 py-1.5"
                      >
                        <span className="text-emerald-400 font-medium">● Sim Victim {v.id}</span>
                        <span className="font-mono text-slate-300">
                          ({v.x}, {v.y}) · {v.confidence}%
                        </span>
                      </div>
                    ))}
                    {detectedHazards.map((h) => (
                      <div
                        key={h.id}
                        className="flex items-center justify-between rounded border border-slate-800 bg-[#080D17] px-2.5 py-1.5"
                      >
                        <span className="text-amber-400 font-medium">▲ {h.category}</span>
                        <span className="font-mono text-slate-300">
                          ({h.x}, {h.y}) · {h.severity}
                        </span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Interactive AI Decision Preview & Explainable AI Panel */}
        <div className="xl:col-span-5">
          <AiDecisionPreviewPanel
            state={state}
            onToggleStepMode={onToggleStepMode}
            onStepDecision={onStepDecision}
            onPauseSimulation={() => onControl('pause')}
            onResumeSimulation={() =>
              onControl(state.simStatus === 'paused' ? 'resume' : 'start')
            }
            onBlockNextStep={handleTestObstacle}
          />
        </div>
      </div>

      <ConfirmModal
        open={confirmReset}
        title="Reset Simulation Environment"
        description="This will reset AGNIX-R01 to the starting coordinates, restore simulated battery to 100%, and re-initialize the current disaster scenario map."
        confirmLabel="Reset Simulation"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          onControl('reset');
        }}
      />
    </div>
  );
};
