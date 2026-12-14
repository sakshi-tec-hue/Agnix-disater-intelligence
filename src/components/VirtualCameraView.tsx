import React, { useEffect, useRef } from 'react';
import type { GridCell, HazardRecord, RobotState, SensorSnapshot, VictimRecord } from '../types.ts';

interface VirtualCameraViewProps {
  grid: GridCell[][];
  gridWidth: number;
  gridHeight: number;
  robot: RobotState;
  sensors: SensorSnapshot;
  victims: VictimRecord[];
  hazards: HazardRecord[];
}

export const VirtualCameraView: React.FC<VirtualCameraViewProps> = ({
  grid,
  gridWidth,
  gridHeight,
  robot,
  sensors,
  victims,
  hazards,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || grid.length === 0) return;

    const w = 440;
    const h = 230;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 2.5D First-Person Corridor Projection from Robot Heading
    ctx.fillStyle = '#070C15';
    ctx.fillRect(0, 0, w, h * 0.48);

    // Floor gradient
    const floorGrad = ctx.createLinearGradient(0, h * 0.48, 0, h);
    floorGrad.addColorStop(0, '#0D1726');
    floorGrad.addColorStop(1, '#162338');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, h * 0.48, w, h * 0.52);

    // Perspective floor grid lines
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.14)';
    ctx.lineWidth = 1;
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * 18, h * 0.48);
      ctx.lineTo(w / 2 + i * 75, h);
      ctx.stroke();
    }

    const dirVec = {
      N: { fx: 0, fy: -1, rx: 1, ry: 0 },
      E: { fx: 1, fy: 0, rx: 0, ry: 1 },
      S: { fx: 0, fy: 1, rx: -1, ry: 0 },
      W: { fx: -1, fy: 0, rx: 0, ry: -1 },
    }[robot.direction];

    // Draw visible cells from farthest (depth 4) to nearest (depth 1)
    for (let depth = 4; depth >= 1; depth--) {
      const scale = 1 / (depth * 0.65);
      const cellScreenW = 140 * scale;
      const cellScreenH = 120 * scale;

      for (let lat = -2; lat <= 2; lat++) {
        const gx = robot.x + dirVec.fx * depth + dirVec.rx * lat;
        const gy = robot.y + dirVec.fy * depth + dirVec.ry * lat;
        if (gx < 0 || gy < 0 || gx >= gridWidth || gy >= gridHeight) continue;
        const cell = grid[gy][gx];

        const cx = w / 2 + lat * cellScreenW;
        const cy = h * 0.5;
        const x0 = cx - cellScreenW / 2;
        const y0 = cy - cellScreenH / 2;

        if (cell.type === 'wall' || cell.type === 'building') {
          ctx.fillStyle = depth === 1 ? '#1E293B' : '#131C2B';
          ctx.fillRect(x0, y0, cellScreenW, cellScreenH);
          ctx.strokeStyle = '#334155';
          ctx.strokeRect(x0, y0, cellScreenW, cellScreenH);
        } else if (cell.type === 'rubble' || cell.type === 'restricted') {
          ctx.fillStyle = cell.type === 'restricted' ? '#4C1D24' : '#45352E';
          ctx.fillRect(x0 + 4, cy, cellScreenW - 8, cellScreenH * 0.5);
          ctx.strokeStyle = '#F59E0B';
          ctx.strokeRect(x0 + 4, cy, cellScreenW - 8, cellScreenH * 0.5);
        } else if (cell.type === 'water') {
          ctx.fillStyle = 'rgba(14, 165, 233, 0.35)';
          ctx.fillRect(x0, cy + cellScreenH * 0.25, cellScreenW, cellScreenH * 0.25);
        } else if (cell.type === 'heat_zone') {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.24)';
          ctx.fillRect(x0, y0 + cellScreenH * 0.3, cellScreenW, cellScreenH * 0.7);
        } else if (cell.type === 'gas_zone') {
          ctx.fillStyle = 'rgba(234, 179, 8, 0.18)';
          ctx.fillRect(x0, y0 + cellScreenH * 0.2, cellScreenW, cellScreenH * 0.75);
        }

        // Check victim in this cell -> draw bounding box overlay
        const vic = victims.find((v) => v.x === gx && v.y === gy);
        if (vic) {
          const bw = cellScreenW * 0.55;
          const bh = cellScreenH * 0.65;
          const bx = cx - bw / 2;
          const by = cy - bh * 0.35;
          ctx.strokeStyle = '#10B981';
          ctx.lineWidth = 2;
          ctx.strokeRect(bx, by, bw, bh);
          ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
          ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = '#34D399';
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillText(`SIM VICTIM ${vic.confidence}%`, bx, by - 4);
        }

        // Check hazard in this cell -> draw hazard reticle
        const haz = hazards.find((hz) => hz.x === gx && hz.y === gy);
        if (haz) {
          const bw = cellScreenW * 0.6;
          const bh = cellScreenH * 0.45;
          const bx = cx - bw / 2;
          const by = cy - bh * 0.1;
          ctx.strokeStyle = haz.severity === 'High' ? '#EF4444' : '#F59E0B';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(bx, by, bw, bh);
          ctx.fillStyle = '#FCD34D';
          ctx.font = '600 9px "JetBrains Mono", monospace';
          ctx.fillText(haz.category.toUpperCase(), bx, by - 4);
        }
      }
    }

    // Center reticle
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 12, h / 2);
    ctx.lineTo(w / 2 + 12, h / 2);
    ctx.moveTo(w / 2, h / 2 - 12);
    ctx.lineTo(w / 2, h / 2 + 12);
    ctx.stroke();
  }, [grid, gridWidth, gridHeight, robot, victims, hazards]);

  return (
    <div className="relative overflow-hidden rounded-lg border border-slate-800 bg-[#070C15]">
      <canvas ref={canvasRef} className="block h-[210px] w-full object-cover" />
      <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between font-mono text-[10px] text-slate-300">
        <span className="bg-[#070B12]/85 px-2 py-0.5 rounded border border-slate-800">
          SIMULATED OPTICAL + THERMAL POV · {robot.direction} HEADING
        </span>
        <span className="bg-[#070B12]/85 px-2 py-0.5 rounded border border-slate-800">
          CLEARANCE {sensors.distanceFront.toFixed(1)}m
        </span>
      </div>
      <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between font-mono text-[10px] text-slate-400">
        <span>TEMP {sensors.temperatureC.toFixed(1)}°C · GAS {sensors.gasPpm} ppm</span>
        <span>{sensors.cameraStatus}</span>
      </div>
    </div>
  );
};
