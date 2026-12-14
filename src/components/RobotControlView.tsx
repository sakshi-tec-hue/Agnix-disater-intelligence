import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bot,
  Compass,
  OctagonAlert,
  Square,
} from 'lucide-react';
import type { RobotControlMode, SimulationStatePayload } from '../types.ts';
import { ConfirmModal } from './ConfirmModal.tsx';
import { DisasterGridCanvas } from './DisasterGridCanvas.tsx';

interface RobotControlViewProps {
  state: SimulationStatePayload;
  onSetMode: (mode: RobotControlMode) => void;
  onMoveCommand: (
    command: 'forward' | 'backward' | 'left' | 'right' | 'stop' | 'emergency_stop',
  ) => Promise<{ ok: boolean; message: string }>;
  onSetDestination: (x: number, y: number) => void;
}

export const RobotControlView: React.FC<RobotControlViewProps> = ({
  state,
  onSetMode,
  onMoveCommand,
  onSetDestination,
}) => {
  const [feedback, setFeedback] = useState<string>('Ready for manual or autonomous commands.');
  const [confirmEStop, setConfirmEStop] = useState(false);

  const sendCommand = async (
    cmd: 'forward' | 'backward' | 'left' | 'right' | 'stop' | 'emergency_stop',
  ) => {
    const res = await onMoveCommand(cmd);
    setFeedback(res.message);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        sendCommand('forward');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        sendCommand('backward');
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        sendCommand('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        sendCommand('right');
      } else if (e.key === ' ') {
        e.preventDefault();
        sendCommand('stop');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const telemetryRows = [
    { label: 'Unit Identifier', value: state.robot.name },
    { label: 'Operational Status', value: state.robot.status },
    { label: 'Coordinates', value: `(${state.robot.x}, ${state.robot.y})` },
    { label: 'Heading Direction', value: state.robot.direction },
    { label: 'Speed', value: `${state.robot.speed.toFixed(1)} m/s` },
    { label: 'Battery (Simulated)', value: `${state.robot.battery.toFixed(1)}%` },
    { label: 'Distance Travelled', value: `${state.robot.distanceTravelled.toFixed(1)} m` },
    {
      label: 'Destination',
      value: state.robot.destination
        ? `(${state.robot.destination.x}, ${state.robot.destination.y})`
        : 'None',
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Left Control Deck */}
      <div className="xl:col-span-5 space-y-5">
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Bot className="h-5 w-5 text-cyan-400" />
              <h2 className="font-display text-base font-semibold text-white">
                Robot Telemetry · {state.robot.name}
              </h2>
            </div>
            <span className="font-mono text-xs text-cyan-300">{state.robot.status}</span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            {telemetryRows.map((row) => (
              <div key={row.label} className="rounded-lg border border-slate-800/80 bg-[#080D17] p-3">
                <span className="text-slate-400">{row.label}</span>
                <p className="mt-1 font-mono text-sm font-semibold text-white">{row.value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#080D17] p-3 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-400">Current Task</span>
              <span className="text-slate-200">{state.robot.currentTask}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Navigation Status</span>
              <span className="text-cyan-300">{state.robot.navigationStatus}</span>
            </div>
          </div>
        </div>

        {/* Mode Switch & Manual Drive D-Pad */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-white">Control Authority</h3>
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#080D17] p-1">
              <button
                type="button"
                onClick={() => onSetMode('autonomous')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.robot.mode === 'autonomous'
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Autonomous
              </button>
              <button
                type="button"
                onClick={() => onSetMode('manual')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  state.robot.mode === 'manual'
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Manual
              </button>
            </div>
          </div>

          {/* Directional D-Pad */}
          <div className="flex flex-col items-center gap-2 py-2">
            <button
              type="button"
              onClick={() => sendCommand('forward')}
              className="flex h-12 w-28 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-white hover:border-cyan-500/60 hover:bg-slate-800 transition-colors"
            >
              <ArrowUp className="h-4 w-4 text-cyan-400" /> Forward
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => sendCommand('left')}
                className="flex h-12 w-24 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-white hover:border-cyan-500/60 hover:bg-slate-800 transition-colors"
              >
                <ArrowLeft className="h-4 w-4 text-cyan-400" /> Left
              </button>
              <button
                type="button"
                onClick={() => sendCommand('stop')}
                className="flex h-12 w-24 items-center justify-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 transition-colors"
              >
                <Square className="h-3.5 w-3.5" /> Stop
              </button>
              <button
                type="button"
                onClick={() => sendCommand('right')}
                className="flex h-12 w-24 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-white hover:border-cyan-500/60 hover:bg-slate-800 transition-colors"
              >
                Right <ArrowRight className="h-4 w-4 text-cyan-400" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => sendCommand('backward')}
              className="flex h-12 w-28 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 text-xs font-medium text-white hover:border-cyan-500/60 hover:bg-slate-800 transition-colors"
            >
              <ArrowDown className="h-4 w-4 text-cyan-400" /> Backward
            </button>
          </div>

          <p className="text-center text-[11px] text-slate-500">
            Keyboard shortcuts: W/A/S/D or Arrow keys to drive · Spacebar to stop · Collision prevention active
          </p>

          <div className="rounded-lg border border-slate-800 bg-[#080D17] px-3.5 py-2.5 font-mono text-xs text-slate-300">
            Feedback: {feedback}
          </div>

          {/* Emergency STOP */}
          <button
            type="button"
            onClick={() => setConfirmEStop(true)}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-3 text-xs font-bold tracking-wide text-white hover:bg-red-500 transition-colors"
          >
            <OctagonAlert className="h-4 w-4" />
            EMERGENCY STOP
          </button>
        </div>
      </div>

      {/* Right Interactive Grid */}
      <div className="xl:col-span-7 rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              Navigation & Collision Feedback Viewport
            </h3>
            <p className="text-xs text-slate-400">
              Click any passable cell to assign a new autonomous target destination
            </p>
          </div>
          <Compass className="h-4 w-4 text-cyan-400" />
        </div>

        <DisasterGridCanvas
          grid={state.grid}
          gridWidth={state.gridWidth}
          gridHeight={state.gridHeight}
          robot={state.robot}
          victims={state.victims}
          hazards={state.hazards}
          heightClass="h-[540px]"
          onCellClick={(c) => onSetDestination(c.x, c.y)}
        />
      </div>

      <ConfirmModal
        open={confirmEStop}
        title="Confirm Emergency STOP"
        description="Engaging Emergency STOP will immediately halt AGNIX-R01 drive actuators, stop the simulation loop, and log a critical safety event."
        confirmLabel="Engage Emergency STOP"
        destructive
        onCancel={() => setConfirmEStop(false)}
        onConfirm={() => {
          setConfirmEStop(false);
          sendCommand('emergency_stop');
        }}
      />
    </div>
  );
};
