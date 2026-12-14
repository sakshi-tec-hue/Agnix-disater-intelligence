import React from 'react';
import { Battery, Camera, Compass, Flame, Gauge, Wind } from 'lucide-react';
import type { SimulationStatePayload } from '../types.ts';

interface SensorsViewProps {
  state: SimulationStatePayload;
}

export const SensorsView: React.FC<SensorsViewProps> = ({ state }) => {
  const s = state.sensors;
  const history = state.sensorHistory.slice(-30);

  const buildPolyline = (values: number[], maxVal: number, h = 90, w = 360) => {
    if (values.length < 2) return '';
    return values
      .map((val, idx) => {
        const x = (idx / (values.length - 1)) * w;
        const clamped = Math.max(0, Math.min(maxVal, val));
        const y = h - 8 - (clamped / maxVal) * (h - 18);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const tempWarning = s.temperatureC >= state.settings.tempWarningC;
  const gasWarning = s.gasPpm >= state.settings.gasWarningPpm;
  const batWarning = s.batteryPct <= state.settings.lowBatteryThreshold;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0D1422] px-5 py-4">
        <div>
          <h2 className="font-display text-base font-semibold text-white">
            Virtual Environmental Sensors (Software Simulation)
          </h2>
          <p className="text-xs text-slate-400">
            All 6 sensor channels are computed deterministically from AGNIX-R01 grid coordinates ({state.robot.x}, {state.robot.y}) and nearby hazard zones.
          </p>
        </div>
        <span className="font-mono text-xs text-cyan-400">SIMULATED TELEMETRY · ACTIVE</span>
      </div>

      {/* 6 Virtual Sensor Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {/* 1. Distance Sensor */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-cyan-400" />
              <h3 className="font-display text-sm font-semibold text-white">1. Distance Sensor (Sim)</h3>
            </div>
            <span className="font-mono text-xs text-emerald-400">● Nominal</span>
          </div>
          <div className="font-mono text-3xl font-bold text-white tabular-nums">
            {s.distanceFront.toFixed(2)} <span className="text-xs font-normal text-slate-400">m front</span>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-xs">
            <div className="rounded border border-slate-800 bg-[#080D17] p-2">
              <span className="text-slate-500">LEFT</span>
              <p className="text-slate-200">{s.distanceLeft.toFixed(1)}m</p>
            </div>
            <div className="rounded border border-slate-800 bg-[#080D17] p-2">
              <span className="text-slate-500">RIGHT</span>
              <p className="text-slate-200">{s.distanceRight.toFixed(1)}m</p>
            </div>
            <div className="rounded border border-slate-800 bg-[#080D17] p-2">
              <span className="text-slate-500">REAR</span>
              <p className="text-slate-200">{s.distanceBack.toFixed(1)}m</p>
            </div>
          </div>
        </div>

        {/* 2. Temperature Sensor */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className={`h-4 w-4 ${tempWarning ? 'text-red-400' : 'text-amber-400'}`} />
              <h3 className="font-display text-sm font-semibold text-white">2. Temperature Sensor (Sim)</h3>
            </div>
            <span className={`font-mono text-xs ${tempWarning ? 'text-red-400' : 'text-emerald-400'}`}>
              {tempWarning ? '▲ Warning' : '● Nominal'}
            </span>
          </div>
          <div className="font-mono text-3xl font-bold text-white tabular-nums">
            {s.temperatureC.toFixed(1)} <span className="text-xs font-normal text-slate-400">°C</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all ${tempWarning ? 'bg-red-500' : 'bg-amber-400'}`}
              style={{ width: `${Math.min(100, (s.temperatureC / 110) * 100)}%` }}
            />
          </div>
          <p className="text-xs text-slate-400">
            Threshold: {state.settings.tempWarningC}°C · Increases near heat_zone cells
          </p>
        </div>

        {/* 3. Gas-Risk Sensor */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wind className={`h-4 w-4 ${gasWarning ? 'text-red-400' : 'text-teal-400'}`} />
              <h3 className="font-display text-sm font-semibold text-white">3. Gas-Risk Sensor (Sim)</h3>
            </div>
            <span className={`font-mono text-xs ${gasWarning ? 'text-red-400' : 'text-emerald-400'}`}>
              {gasWarning ? '▲ Elevated Risk' : '● Nominal'}
            </span>
          </div>
          <div className="font-mono text-3xl font-bold text-white tabular-nums">
            {s.gasPpm} <span className="text-xs font-normal text-slate-400">ppm</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all ${gasWarning ? 'bg-red-500' : 'bg-teal-400'}`}
              style={{ width: `${Math.min(100, (s.gasPpm / 350) * 100)}%` }}
            />
          </div>
          <p className="text-xs text-slate-400">
            Threshold: {state.settings.gasWarningPpm} ppm · Scales near gas_zone cells
          </p>
        </div>

        {/* 4. Environmental Condition Monitor */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-cyan-400" />
              <h3 className="font-display text-sm font-semibold text-white">4. Environment Monitor (Sim)</h3>
            </div>
            <span className="font-mono text-xs text-cyan-300">{s.envCondition}</span>
          </div>
          <div className="font-mono text-3xl font-bold text-white tabular-nums">
            {s.airQualityIndex} <span className="text-xs font-normal text-slate-400">AQI</span>
          </div>
          <div className="flex justify-between text-xs text-slate-400 border-t border-slate-800 pt-2">
            <span>Relative Humidity (Sim)</span>
            <span className="font-mono text-slate-200">{s.humidityPct}%</span>
          </div>
        </div>

        {/* 5. Battery Monitor */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Battery className={`h-4 w-4 ${batWarning ? 'text-red-400' : 'text-emerald-400'}`} />
              <h3 className="font-display text-sm font-semibold text-white">5. Battery Monitor (Sim)</h3>
            </div>
            <span className={`font-mono text-xs ${batWarning ? 'text-red-400' : 'text-emerald-400'}`}>
              {batWarning ? '▲ Low Reserve' : '● Nominal'}
            </span>
          </div>
          <div className="font-mono text-3xl font-bold text-white tabular-nums">
            {s.batteryPct.toFixed(1)} <span className="text-xs font-normal text-slate-400">%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all ${batWarning ? 'bg-red-500' : 'bg-emerald-400'}`}
              style={{ width: `${s.batteryPct}%` }}
            />
          </div>
          <p className="text-xs text-slate-400">
            Drain rate: {state.settings.batteryDrainPerMove}% per grid step
          </p>
        </div>

        {/* 6. Virtual Camera Status */}
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Camera className="h-4 w-4 text-cyan-400" />
              <h3 className="font-display text-sm font-semibold text-white">6. Virtual Camera Status (Sim)</h3>
            </div>
            <span className="font-mono text-xs text-emerald-400">● Online (Virtual)</span>
          </div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums">
            {s.visibleCells} <span className="text-xs font-normal text-slate-400">cells in FOV</span>
          </div>
          <p className="text-xs text-slate-400">{s.cameraStatus} · 5×5 perception matrix</p>
        </div>
      </div>

      {/* Live Multi-Channel SVG Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display text-sm font-semibold text-white">
              Simulated Temperature History (°C)
            </span>
            <span className="font-mono text-amber-400">{s.temperatureC.toFixed(1)}°C</span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
            <svg viewBox="0 0 360 90" className="w-full h-28">
              <line x1="0" y1="25" x2="360" y2="25" stroke="#1E293B" strokeDasharray="3 3" />
              <line x1="0" y1="55" x2="360" y2="55" stroke="#1E293B" strokeDasharray="3 3" />
              <polyline
                fill="none"
                stroke="#F59E0B"
                strokeWidth="2"
                points={buildPolyline(history.map((h) => h.temperatureC), 110)}
              />
            </svg>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-[#0D1422] p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display text-sm font-semibold text-white">
              Simulated Gas Concentration History (ppm)
            </span>
            <span className="font-mono text-teal-400">{s.gasPpm} ppm</span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#080D17] p-3">
            <svg viewBox="0 0 360 90" className="w-full h-28">
              <line x1="0" y1="25" x2="360" y2="25" stroke="#1E293B" strokeDasharray="3 3" />
              <line x1="0" y1="55" x2="360" y2="55" stroke="#1E293B" strokeDasharray="3 3" />
              <polyline
                fill="none"
                stroke="#14B8A6"
                strokeWidth="2"
                points={buildPolyline(history.map((h) => h.gasPpm), 350)}
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};
