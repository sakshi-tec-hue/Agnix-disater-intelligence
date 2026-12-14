import React, { useState } from 'react';
import { Flag, Flame, Layers, MousePointer, PlusSquare, RotateCcw, Trash2, UserPlus } from 'lucide-react';
import type {
  Coord,
  HazardCategory,
  HazardSeverity,
  ScenarioId,
  SimulationStatePayload,
} from '../types.ts';
import { ConfirmModal } from './ConfirmModal.tsx';
import { DisasterGridCanvas } from './DisasterGridCanvas.tsx';

interface DisasterMapViewProps {
  state: SimulationStatePayload;
  onEditCell: (
    x: number,
    y: number,
    tool: 'obstacle' | 'victim' | 'hazard' | 'clear',
    hazardCategory?: HazardCategory,
    hazardSeverity?: HazardSeverity,
  ) => void;
  onSetDestination: (x: number, y: number) => void;
  onSwitchScenario: (scenarioId: ScenarioId) => void;
  onResetMap: () => void;
}

type MapTool = 'inspect' | 'destination' | 'obstacle' | 'victim' | 'hazard' | 'clear';

export const DisasterMapView: React.FC<DisasterMapViewProps> = ({
  state,
  onEditCell,
  onSetDestination,
  onSwitchScenario,
  onResetMap,
}) => {
  const [activeTool, setActiveTool] = useState<MapTool>('inspect');
  const [hazardCat, setHazardCat] = useState<HazardCategory>('High-temperature zone');
  const [hazardSev, setHazardSev] = useState<HazardSeverity>('High');
  const [selectedCell, setSelectedCell] = useState<Coord | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleCellClick = (coord: Coord) => {
    setSelectedCell(coord);
    if (activeTool === 'inspect') return;
    if (activeTool === 'destination') {
      onSetDestination(coord.x, coord.y);
      return;
    }
    onEditCell(coord.x, coord.y, activeTool, hazardCat, hazardSev);
  };

  const inspected = selectedCell ? state.grid[selectedCell.y]?.[selectedCell.x] : null;
  const inspectedVictim = selectedCell
    ? state.victims.find((v) => v.x === selectedCell.x && v.y === selectedCell.y)
    : null;
  const inspectedHazard = selectedCell
    ? state.hazards.find((h) => h.x === selectedCell.x && h.y === selectedCell.y)
    : null;

  const tools: Array<{ id: MapTool; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'inspect', label: 'Inspect Cell', icon: MousePointer },
    { id: 'destination', label: 'Set Target', icon: Flag },
    { id: 'obstacle', label: 'Add Rubble', icon: PlusSquare },
    { id: 'victim', label: 'Add Sim Victim', icon: UserPlus },
    { id: 'hazard', label: 'Add Hazard', icon: Flame },
    { id: 'clear', label: 'Clear Cell', icon: Trash2 },
  ];

  return (
    <div className="space-y-5">
      {/* Top Scenario & Map Tool Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D1422] px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-400 mr-1">
            <Layers className="h-3.5 w-3.5" /> Scenario:
          </span>
          {(['earthquake', 'fire', 'flood'] as ScenarioId[]).map((sid) => (
            <button
              key={sid}
              type="button"
              onClick={() => onSwitchScenario(sid)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                state.scenario.id === sid
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'border border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {sid}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Map
        </button>
      </div>

      {/* Tool Palette */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D1422] px-5 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {tools.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTool(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTool === t.id
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'border border-transparent text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {activeTool === 'hazard' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={hazardCat}
              onChange={(e) => setHazardCat(e.target.value as HazardCategory)}
              className="rounded-lg border border-slate-700 bg-[#080D17] px-2.5 py-1.5 text-slate-200"
            >
              <option value="High-temperature zone">High-temperature zone</option>
              <option value="Gas-risk zone">Gas-risk zone</option>
              <option value="Structural blockage">Structural blockage</option>
              <option value="Restricted area">Restricted area</option>
              <option value="Flood water risk">Flood water risk</option>
            </select>
            <select
              value={hazardSev}
              onChange={(e) => setHazardSev(e.target.value as HazardSeverity)}
              className="rounded-lg border border-slate-700 bg-[#080D17] px-2.5 py-1.5 text-slate-200"
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </div>
        )}
      </div>

      {/* Map + Inspector + Legend */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="xl:col-span-9 rounded-xl border border-slate-800 bg-[#0D1422] p-4">
          <DisasterGridCanvas
            grid={state.grid}
            gridWidth={state.gridWidth}
            gridHeight={state.gridHeight}
            robot={state.robot}
            victims={state.victims}
            hazards={state.hazards}
            decisionPreview={state.decisionPreview}
            previousPath={state.lastRouteChange?.previousPath}
            showAllHiddenMarkers={true}
            selectedCell={selectedCell}
            heightClass="h-[520px]"
            onCellClick={handleCellClick}
          />
        </div>

        <div className="xl:col-span-3 space-y-5">
          {/* Selected Cell Inspector */}
          <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-4 space-y-3">
            <h3 className="font-display text-sm font-semibold text-white">Location Inspector</h3>
            {!inspected ? (
              <p className="text-xs text-slate-500">
                Click any grid coordinate to inspect terrain, thermal/gas simulation values, or markers.
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Coordinates</span>
                  <span className="font-mono text-white">({inspected.x}, {inspected.y})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Cell Type</span>
                  <span className="font-mono text-cyan-300 uppercase">{inspected.type}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Visibility</span>
                  <span className="text-slate-200">{inspected.explored ? 'Explored' : 'Unexplored'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Sim Temp / Gas</span>
                  <span className="font-mono text-slate-200">
                    {inspected.baseTemp.toFixed(1)}°C · {inspected.baseGas} ppm
                  </span>
                </div>
                {inspected.label && (
                  <div className="flex justify-between">
                    <span className="text-slate-400">Sector Label</span>
                    <span className="text-slate-200">{inspected.label}</span>
                  </div>
                )}
                {inspectedVictim && (
                  <div className="mt-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5">
                    <p className="font-medium text-emerald-300">Simulated Victim ({inspectedVictim.id})</p>
                    <p className="mt-0.5 text-slate-300">
                      Status: {inspectedVictim.status} · Conf {inspectedVictim.confidence}%
                    </p>
                  </div>
                )}
                {inspectedHazard && (
                  <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
                    <p className="font-medium text-amber-300">{inspectedHazard.category}</p>
                    <p className="mt-0.5 text-slate-300">
                      Severity: {inspectedHazard.severity} · {inspectedHazard.precaution}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Color-Coded Legend */}
          <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-4 space-y-2.5">
            <h3 className="font-display text-sm font-semibold text-white">Map Symbol Legend</h3>
            <div className="grid grid-cols-1 gap-2 text-xs text-slate-300">
              {[
                { color: 'bg-[#0F172A] border-slate-700', label: 'Road / Clear Pathway' },
                { color: 'bg-[#1E293B] border-slate-600', label: 'Building / Structure' },
                { color: 'bg-[#3B2F2F] border-amber-600/50', label: 'Rubble / Blocked Area' },
                { color: 'bg-[#38151D] border-red-500/50', label: 'Restricted Exclusion Zone' },
                { color: 'bg-[#0C2D48] border-sky-400/50', label: 'Flood Water (Impassable)' },
                { color: 'bg-[#422006] border-red-500/60', label: 'High-Temperature Zone' },
                { color: 'bg-[#2E2A0B] border-yellow-500/60', label: 'Gas-Risk Zone' },
                { color: 'bg-[#0C2D2B] border-teal-500/60', label: 'Safe Staging / Extraction Zone' },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2.5">
                  <span className={`h-3.5 w-3.5 rounded-sm border shrink-0 ${item.color}`} />
                  <span>{item.label}</span>
                </div>
              ))}
              <div className="pt-1 border-t border-slate-800 space-y-1.5">
                <div className="flex items-center gap-2.5">
                  <span className="h-3 w-3 rounded-full bg-cyan-400 shrink-0" />
                  <span>AGNIX-R01 Autonomous Robot</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="h-3 w-3 rounded-full bg-emerald-400 shrink-0" />
                  <span>Simulated Victim Location</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-red-400 text-xs leading-none shrink-0">▲</span>
                  <span>Simulated Hazard Marker</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmReset}
        title="Reset Disaster Map"
        description="All operator-placed obstacles, victim markers, and custom hazards on this scenario grid will be cleared and restored to defaults."
        confirmLabel="Reset Map"
        destructive
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          onResetMap();
        }}
      />
    </div>
  );
};
