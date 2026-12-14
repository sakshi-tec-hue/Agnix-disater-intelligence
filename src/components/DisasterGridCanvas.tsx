import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import type {
  Coord,
  DecisionPreview,
  GridCell,
  HazardRecord,
  RobotState,
  VictimRecord,
} from '../types.ts';

interface DisasterGridCanvasProps {
  grid: GridCell[][];
  gridWidth: number;
  gridHeight: number;
  robot: RobotState;
  victims: VictimRecord[];
  hazards: HazardRecord[];
  decisionPreview?: DecisionPreview;
  previousPath?: Coord[];
  showAllHiddenMarkers?: boolean;
  interactive?: boolean;
  selectedCell?: Coord | null;
  heightClass?: string;
  onCellClick?: (coord: Coord) => void;
}

const CELL_COLORS: Record<string, string> = {
  road: '#0F172A',
  safe_zone: '#0C2D2B',
  building: '#1E293B',
  wall: '#090D16',
  rubble: '#3B2F2F',
  restricted: '#38151D',
  water: '#0C2D48',
  heat_zone: '#422006',
  gas_zone: '#2E2A0B',
};

export const DisasterGridCanvas: React.FC<DisasterGridCanvasProps> = ({
  grid,
  gridWidth,
  gridHeight,
  robot,
  victims,
  hazards,
  decisionPreview,
  previousPath,
  showAllHiddenMarkers = false,
  interactive = true,
  selectedCell = null,
  heightClass = 'h-[420px]',
  onCellClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0, moved: false });
  const [hoverCoord, setHoverCoord] = useState<Coord | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || grid.length === 0) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width));
    const height = Math.max(240, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#060A11';
    ctx.fillRect(0, 0, width, height);

    const baseCellSize = Math.min((width - 24) / gridWidth, (height - 24) / gridHeight);
    const cellSize = baseCellSize * zoom;
    const totalW = cellSize * gridWidth;
    const totalH = cellSize * gridHeight;
    const offsetX = (width - totalW) / 2 + pan.x;
    const offsetY = (height - totalH) / 2 + pan.y;

    // 1. Draw Grid Cells
    for (let y = 0; y < gridHeight; y++) {
      for (let x = 0; x < gridWidth; x++) {
        const cell = grid[y][x];
        const px = offsetX + x * cellSize;
        const py = offsetY + y * cellSize;

        ctx.fillStyle = CELL_COLORS[cell.type] || '#0F172A';
        ctx.fillRect(px, py, cellSize - 0.5, cellSize - 0.5);

        // Hatch pattern for buildings/rubble/restricted
        if (cell.type === 'building') {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 2, py + 2, Math.max(2, cellSize - 4), Math.max(2, cellSize - 4));
        } else if (cell.type === 'rubble') {
          ctx.fillStyle = 'rgba(217, 119, 6, 0.32)';
          ctx.fillRect(px + cellSize * 0.2, py + cellSize * 0.2, cellSize * 0.25, cellSize * 0.25);
          ctx.fillRect(px + cellSize * 0.55, py + cellSize * 0.52, cellSize * 0.25, cellSize * 0.25);
        } else if (cell.type === 'water') {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px + 3, py + cellSize * 0.45);
          ctx.lineTo(px + cellSize - 3, py + cellSize * 0.45);
          ctx.stroke();
        } else if (cell.type === 'heat_zone') {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
          ctx.fillRect(px + 1, py + 1, cellSize - 2, cellSize - 2);
        } else if (cell.type === 'gas_zone') {
          ctx.fillStyle = 'rgba(234, 179, 8, 0.22)';
          ctx.fillRect(px + 1, py + 1, cellSize - 2, cellSize - 2);
        } else if (cell.type === 'safe_zone') {
          ctx.strokeStyle = 'rgba(20, 184, 166, 0.45)';
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 1.5, py + 1.5, Math.max(2, cellSize - 3), Math.max(2, cellSize - 3));
        }

        // Unexplored Fog Overlay (partially observable environment)
        if (!cell.explored && cell.type !== 'wall') {
          ctx.fillStyle = 'rgba(4, 7, 13, 0.56)';
          ctx.fillRect(px, py, cellSize, cellSize);
        }

        // Grid hairline
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
        ctx.lineWidth = 0.6;
        ctx.strokeRect(px, py, cellSize, cellSize);
      }
    }

    // 1.8 Previous Obstructed Route (if route recalculated)
    if (previousPath && previousPath.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = Math.max(1.5, cellSize * 0.11);
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      previousPath.forEach((pt, idx) => {
        const cx = offsetX + (pt.x + 0.5) * cellSize;
        const cy = offsetY + (pt.y + 0.5) * cellSize;
        if (idx === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 2. Planned A* Navigation Path
    if (robot.plannedPath && robot.plannedPath.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#06B6D4';
      ctx.lineWidth = Math.max(2, cellSize * 0.14);
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      robot.plannedPath.forEach((pt, idx) => {
        const cx = offsetX + (pt.x + 0.5) * cellSize;
        const cy = offsetY + (pt.y + 0.5) * cellSize;
        if (idx === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
      ctx.restore();
    }

    // 2.5 AI Decision Preview: Evaluated Candidates & Highlighted Selected Next Move
    if (decisionPreview) {
      for (const c of decisionPreview.candidates) {
        if (c.target.x < 0 || c.target.y < 0 || c.target.x >= gridWidth || c.target.y >= gridHeight) {
          continue;
        }
        const cx = offsetX + c.target.x * cellSize;
        const cy = offsetY + c.target.y * cellSize;

        if (c.selected) {
          ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
          ctx.fillRect(cx + 1.5, cy + 1.5, cellSize - 3, cellSize - 3);
          ctx.strokeStyle = '#10B981';
          ctx.lineWidth = 2.2;
          ctx.strokeRect(cx + 1.5, cy + 1.5, cellSize - 3, cellSize - 3);
        } else if (!c.allowed) {
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(cx + 2, cy + 2, cellSize - 4, cellSize - 4);
        } else {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.lineWidth = 1;
          ctx.strokeRect(cx + 2, cy + 2, cellSize - 4, cellSize - 4);
        }
      }

      const nextCoord = decisionPreview.selectedAction.nextCoord;
      if (nextCoord) {
        const x1 = offsetX + (robot.x + 0.5) * cellSize;
        const y1 = offsetY + (robot.y + 0.5) * cellSize;
        const x2 = offsetX + (nextCoord.x + 0.5) * cellSize;
        const y2 = offsetY + (nextCoord.y + 0.5) * cellSize;
        const angle = Math.atan2(y2 - y1, x2 - x1);
        ctx.save();
        ctx.strokeStyle = '#34D399';
        ctx.fillStyle = '#34D399';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        const headLen = Math.max(5, cellSize * 0.22);
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - headLen * Math.cos(angle - 0.5), y2 - headLen * Math.sin(angle - 0.5));
        ctx.lineTo(x2 - headLen * Math.cos(angle + 0.5), y2 - headLen * Math.sin(angle + 0.5));
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 3. Destination Marker
    if (robot.destination) {
      const dx = offsetX + (robot.destination.x + 0.5) * cellSize;
      const dy = offsetY + (robot.destination.y + 0.5) * cellSize;
      ctx.strokeStyle = '#14B8A6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(5, cellSize * 0.34), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#14B8A6';
      ctx.beginPath();
      ctx.arc(dx, dy, Math.max(2.5, cellSize * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Hazard Markers
    for (const h of hazards) {
      if (!h.detected && !showAllHiddenMarkers && !grid[h.y]?.[h.x]?.explored) continue;
      const hx = offsetX + (h.x + 0.5) * cellSize;
      const hy = offsetY + (h.y + 0.5) * cellSize;
      const r = Math.max(4, cellSize * 0.28);
      ctx.fillStyle =
        h.severity === 'High'
          ? 'rgba(239, 68, 68, 0.92)'
          : h.severity === 'Medium'
            ? 'rgba(245, 158, 11, 0.92)'
            : 'rgba(234, 179, 8, 0.85)';
      ctx.beginPath();
      ctx.moveTo(hx, hy - r);
      ctx.lineTo(hx + r, hy + r * 0.8);
      ctx.lineTo(hx - r, hy + r * 0.8);
      ctx.closePath();
      ctx.fill();
    }

    // 5. Victim Markers (Simulated)
    for (const v of victims) {
      const visible = v.detected || showAllHiddenMarkers || grid[v.y]?.[v.x]?.explored;
      if (!visible) continue;
      const vx = offsetX + (v.x + 0.5) * cellSize;
      const vy = offsetY + (v.y + 0.5) * cellSize;
      const r = Math.max(4, cellSize * 0.28);

      ctx.strokeStyle = v.detected ? '#10B981' : '#94A3B8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(vx, vy, r * 1.3, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = v.status === 'Reviewed' ? '#10B981' : '#38BDF8';
      ctx.beginPath();
      ctx.arc(vx, vy, r * 0.68, 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Selected / Hovered Cell Highlight
    const highlight = selectedCell || hoverCoord;
    if (highlight) {
      const sx = offsetX + highlight.x * cellSize;
      const sy = offsetY + highlight.y * cellSize;
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(sx + 1, sy + 1, cellSize - 2, cellSize - 2);
    }

    // 7. Autonomous Robot AGNIX-R01 + Perception Cone
    const rx = offsetX + (robot.x + 0.5) * cellSize;
    const ry = offsetY + (robot.y + 0.5) * cellSize;

    // Perception radius circle
    ctx.strokeStyle = 'rgba(6, 182, 212, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(rx, ry, cellSize * 2.3, 0, Math.PI * 2);
    ctx.stroke();

    // Directional cone
    const angleMap = { N: -Math.PI / 2, E: 0, S: Math.PI / 2, W: Math.PI };
    const angle = angleMap[robot.direction];
    ctx.fillStyle = 'rgba(6, 182, 212, 0.16)';
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.arc(rx, ry, cellSize * 2.4, angle - 0.45, angle + 0.45);
    ctx.closePath();
    ctx.fill();

    // Robot body
    const bodyR = Math.max(6, cellSize * 0.38);
    ctx.fillStyle = robot.status === 'EMERGENCY_STOP' ? '#EF4444' : '#06B6D4';
    ctx.beginPath();
    ctx.arc(rx, ry, bodyR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ECFEFF';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Forward indicator notch
    ctx.strokeStyle = '#070B12';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + Math.cos(angle) * bodyR, ry + Math.sin(angle) * bodyR);
    ctx.stroke();

    ctx.restore();
  }, [
    grid,
    gridWidth,
    gridHeight,
    robot,
    victims,
    hazards,
    decisionPreview,
    previousPath,
    zoom,
    pan,
    hoverCoord,
    selectedCell,
    showAllHiddenMarkers,
  ]);

  const clientToGrid = (clientX: number, clientY: number): Coord | null => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return null;
    const rect = container.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width));
    const height = Math.max(240, Math.floor(rect.height));
    const baseCellSize = Math.min((width - 24) / gridWidth, (height - 24) / gridHeight);
    const cellSize = baseCellSize * zoom;
    const totalW = cellSize * gridWidth;
    const totalH = cellSize * gridHeight;
    const offsetX = (width - totalW) / 2 + pan.x;
    const offsetY = (height - totalH) / 2 + pan.y;

    const gx = Math.floor((clientX - rect.left - offsetX) / cellSize);
    const gy = Math.floor((clientY - rect.top - offsetY) / cellSize);
    if (gx < 0 || gy < 0 || gx >= gridWidth || gy >= gridHeight) return null;
    return { x: gx, y: gy };
  };

  return (
    <div className={`relative w-full ${heightClass} overflow-hidden rounded-lg border border-slate-800 bg-[#060A11]`}>
      <div
        ref={containerRef}
        className={`h-full w-full ${interactive ? 'cursor-crosshair' : 'cursor-default'}`}
        onMouseDown={(e) => {
          if (!interactive) return;
          setDragging(true);
          dragStartRef.current = {
            x: e.clientX,
            y: e.clientY,
            panX: pan.x,
            panY: pan.y,
            moved: false,
          };
        }}
        onMouseMove={(e) => {
          if (dragging) {
            const dx = e.clientX - dragStartRef.current.x;
            const dy = e.clientY - dragStartRef.current.y;
            if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
              dragStartRef.current.moved = true;
            }
            setPan({ x: dragStartRef.current.panX + dx, y: dragStartRef.current.panY + dy });
          }
          setHoverCoord(clientToGrid(e.clientX, e.clientY));
        }}
        onMouseUp={(e) => {
          if (dragging && !dragStartRef.current.moved && onCellClick) {
            const coord = clientToGrid(e.clientX, e.clientY);
            if (coord) onCellClick(coord);
          }
          setDragging(false);
        }}
        onMouseLeave={() => {
          setDragging(false);
          setHoverCoord(null);
        }}
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
      </div>

      {/* Top-Left Coordinate Probe */}
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2 rounded-md border border-slate-800/90 bg-[#0A101B]/90 px-2.5 py-1 font-mono text-[11px] text-slate-300">
        <span>AGNIX-R01 ({robot.x}, {robot.y}) {robot.direction}</span>
        {hoverCoord && (
          <>
            <span className="text-slate-600">·</span>
            <span className="text-cyan-300">
              Cursor ({hoverCoord.x}, {hoverCoord.y}) {grid[hoverCoord.y]?.[hoverCoord.x]?.type}
            </span>
          </>
        )}
      </div>

      {/* Top-Right Zoom Controls */}
      {interactive && (
        <div className="absolute top-3 right-3 flex items-center gap-1 rounded-md border border-slate-800 bg-[#0A101B]/90 p-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.2).toFixed(2))))}
            className="rounded p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            title="Zoom Out"
            aria-label="Zoom out map"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="px-1.5 font-mono text-[11px] text-slate-400">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))}
            className="rounded p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            title="Zoom In"
            aria-label="Zoom in map"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="rounded p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
            title="Reset View"
            aria-label="Reset map zoom and pan"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
