import { GRID_HEIGHT, GRID_WIDTH, isCellPassable } from './scenarios.ts';
import type {
  CandidateMoveEvaluation,
  Coord,
  DecisionPhaseIndex,
  DecisionPreview,
  Direction,
  GridCell,
  HazardRecord,
  PathAlgorithmMetrics,
  RobotState,
  ScenarioDefinition,
  SensorSnapshot,
  SimulationSettings,
  VictimRecord,
} from '../src/types.ts';

const DIRS: Array<{ dx: number; dy: number }> = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
];

function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

function cellTraversalCost(cell: GridCell, hazardWeight: number): number {
  if (cell.type === 'heat_zone' || cell.type === 'gas_zone') {
    return 1 + Math.max(0, hazardWeight);
  }
  return 1;
}

function reconstructPath(cameFrom: Map<string, Coord>, current: Coord, start: Coord): Coord[] {
  const path: Coord[] = [current];
  let curr = current;
  while (curr.x !== start.x || curr.y !== start.y) {
    const prev = cameFrom.get(coordKey(curr.x, curr.y));
    if (!prev) break;
    path.unshift(prev);
    curr = prev;
  }
  return path;
}

/**
 * A* Pathfinding Algorithm
 * Uses Manhattan distance heuristic and configurable hazard cost penalties
 * so the autonomous agent avoids thermal/gas zones when safe detours exist.
 */
export function runAStar(
  grid: GridCell[][],
  start: Coord,
  goal: Coord,
  hazardWeight = 4,
): PathAlgorithmMetrics {
  const t0 = performance.now();
  if (!grid[goal.y]?.[goal.x] || !isCellPassable(grid[goal.y][goal.x].type)) {
    return {
      algorithm: 'A*',
      found: false,
      pathLength: 0,
      nodesExpanded: 0,
      executionMs: Number((performance.now() - t0).toFixed(3)),
      totalCost: 0,
      path: [],
    };
  }

  const openSet: Array<{ x: number; y: number; f: number }> = [
    { x: start.x, y: start.y, f: Math.abs(goal.x - start.x) + Math.abs(goal.y - start.y) },
  ];
  const cameFrom = new Map<string, Coord>();
  const gScore = new Map<string, number>([[coordKey(start.x, start.y), 0]]);
  const closed = new Set<string>();
  let nodesExpanded = 0;

  while (openSet.length > 0) {
    openSet.sort((a, b) => a.f - b.f);
    const current = openSet.shift()!;
    const cKey = coordKey(current.x, current.y);
    if (closed.has(cKey)) continue;
    closed.add(cKey);
    nodesExpanded++;

    if (current.x === goal.x && current.y === goal.y) {
      const path = reconstructPath(cameFrom, current, start);
      return {
        algorithm: 'A*',
        found: true,
        pathLength: Math.max(0, path.length - 1),
        nodesExpanded,
        executionMs: Number((performance.now() - t0).toFixed(3)),
        totalCost: gScore.get(cKey) ?? path.length - 1,
        path,
      };
    }

    for (const d of DIRS) {
      const nx = current.x + d.dx;
      const ny = current.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= GRID_WIDTH || ny >= GRID_HEIGHT) continue;
      const neighbor = grid[ny][nx];
      if (!isCellPassable(neighbor.type)) continue;

      const nKey = coordKey(nx, ny);
      if (closed.has(nKey)) continue;

      const tentativeG = (gScore.get(cKey) ?? Infinity) + cellTraversalCost(neighbor, hazardWeight);
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        cameFrom.set(nKey, { x: current.x, y: current.y });
        gScore.set(nKey, tentativeG);
        const h = Math.abs(goal.x - nx) + Math.abs(goal.y - ny);
        openSet.push({ x: nx, y: ny, f: tentativeG + h });
      }
    }
  }

  return {
    algorithm: 'A*',
    found: false,
    pathLength: 0,
    nodesExpanded,
    executionMs: Number((performance.now() - t0).toFixed(3)),
    totalCost: 0,
    path: [],
  };
}

/**
 * Breadth-First Search (BFS) for shortest-step baseline comparison.
 */
export function runBFS(grid: GridCell[][], start: Coord, goal: Coord): PathAlgorithmMetrics {
  const t0 = performance.now();
  if (!grid[goal.y]?.[goal.x] || !isCellPassable(grid[goal.y][goal.x].type)) {
    return {
      algorithm: 'BFS',
      found: false,
      pathLength: 0,
      nodesExpanded: 0,
      executionMs: Number((performance.now() - t0).toFixed(3)),
      totalCost: 0,
      path: [],
    };
  }

  const queue: Coord[] = [start];
  const visited = new Set<string>([coordKey(start.x, start.y)]);
  const cameFrom = new Map<string, Coord>();
  let nodesExpanded = 0;

  while (queue.length > 0) {
    const current = queue.shift()!;
    nodesExpanded++;

    if (current.x === goal.x && current.y === goal.y) {
      const path = reconstructPath(cameFrom, current, start);
      return {
        algorithm: 'BFS',
        found: true,
        pathLength: Math.max(0, path.length - 1),
        nodesExpanded,
        executionMs: Number((performance.now() - t0).toFixed(3)),
        totalCost: Math.max(0, path.length - 1),
        path,
      };
    }

    for (const d of DIRS) {
      const nx = current.x + d.dx;
      const ny = current.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= GRID_WIDTH || ny >= GRID_HEIGHT) continue;
      const nKey = coordKey(nx, ny);
      if (visited.has(nKey)) continue;
      if (!isCellPassable(grid[ny][nx].type)) continue;

      visited.add(nKey);
      cameFrom.set(nKey, current);
      queue.push({ x: nx, y: ny });
    }
  }

  return {
    algorithm: 'BFS',
    found: false,
    pathLength: 0,
    nodesExpanded,
    executionMs: Number((performance.now() - t0).toFixed(3)),
    totalCost: 0,
    path: [],
  };
}

/**
 * Dijkstra's Algorithm (weighted uniform-cost search without heuristic) for comparison.
 */
export function runDijkstra(
  grid: GridCell[][],
  start: Coord,
  goal: Coord,
  hazardWeight = 4,
): PathAlgorithmMetrics {
  const t0 = performance.now();
  if (!grid[goal.y]?.[goal.x] || !isCellPassable(grid[goal.y][goal.x].type)) {
    return {
      algorithm: 'Dijkstra',
      found: false,
      pathLength: 0,
      nodesExpanded: 0,
      executionMs: Number((performance.now() - t0).toFixed(3)),
      totalCost: 0,
      path: [],
    };
  }

  const pq: Array<{ x: number; y: number; dist: number }> = [{ x: start.x, y: start.y, dist: 0 }];
  const distMap = new Map<string, number>([[coordKey(start.x, start.y), 0]]);
  const cameFrom = new Map<string, Coord>();
  const visited = new Set<string>();
  let nodesExpanded = 0;

  while (pq.length > 0) {
    pq.sort((a, b) => a.dist - b.dist);
    const current = pq.shift()!;
    const cKey = coordKey(current.x, current.y);
    if (visited.has(cKey)) continue;
    visited.add(cKey);
    nodesExpanded++;

    if (current.x === goal.x && current.y === goal.y) {
      const path = reconstructPath(cameFrom, current, start);
      return {
        algorithm: 'Dijkstra',
        found: true,
        pathLength: Math.max(0, path.length - 1),
        nodesExpanded,
        executionMs: Number((performance.now() - t0).toFixed(3)),
        totalCost: distMap.get(cKey) ?? path.length - 1,
        path,
      };
    }

    for (const d of DIRS) {
      const nx = current.x + d.dx;
      const ny = current.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= GRID_WIDTH || ny >= GRID_HEIGHT) continue;
      const neighbor = grid[ny][nx];
      if (!isCellPassable(neighbor.type)) continue;

      const nKey = coordKey(nx, ny);
      if (visited.has(nKey)) continue;

      const newDist = current.dist + cellTraversalCost(neighbor, hazardWeight);
      if (newDist < (distMap.get(nKey) ?? Infinity)) {
        distMap.set(nKey, newDist);
        cameFrom.set(nKey, { x: current.x, y: current.y });
        pq.push({ x: nx, y: ny, dist: newDist });
      }
    }
  }

  return {
    algorithm: 'Dijkstra',
    found: false,
    pathLength: 0,
    nodesExpanded,
    executionMs: Number((performance.now() - t0).toFixed(3)),
    totalCost: 0,
    path: [],
  };
}

export function comparePathfindingAlgorithms(
  grid: GridCell[][],
  start: Coord,
  goal: Coord,
  hazardWeight: number,
): PathAlgorithmMetrics[] {
  return [
    runAStar(grid, start, goal, hazardWeight),
    runDijkstra(grid, start, goal, hazardWeight),
    runBFS(grid, start, goal),
  ];
}

function rayDistanceMeters(grid: GridCell[][], x: number, y: number, dx: number, dy: number): number {
  for (let step = 1; step <= 6; step++) {
    const nx = x + dx * step;
    const ny = y + dy * step;
    if (nx < 0 || ny < 0 || nx >= GRID_WIDTH || ny >= GRID_HEIGHT) {
      return Number(((step - 0.5) * 1.2).toFixed(2));
    }
    if (!isCellPassable(grid[ny][nx].type)) {
      return Number(((step - 0.5) * 1.2).toFixed(2));
    }
  }
  return 7.5;
}

function directionVectors(dir: Direction): {
  front: [number, number];
  left: [number, number];
  right: [number, number];
  back: [number, number];
} {
  switch (dir) {
    case 'N':
      return { front: [0, -1], left: [-1, 0], right: [1, 0], back: [0, 1] };
    case 'E':
      return { front: [1, 0], left: [0, -1], right: [0, 1], back: [-1, 0] };
    case 'S':
      return { front: [0, 1], left: [1, 0], right: [-1, 0], back: [0, -1] };
    case 'W':
      return { front: [-1, 0], left: [0, 1], right: [0, -1], back: [1, 0] };
  }
}

export function computeSensorReadings(
  grid: GridCell[][],
  robot: RobotState,
  scenario: ScenarioDefinition,
  settings: SimulationSettings,
  isRunning: boolean,
): SensorSnapshot {
  const vecs = directionVectors(robot.direction);
  const distanceFront = rayDistanceMeters(grid, robot.x, robot.y, vecs.front[0], vecs.front[1]);
  const distanceLeft = rayDistanceMeters(grid, robot.x, robot.y, vecs.left[0], vecs.left[1]);
  const distanceRight = rayDistanceMeters(grid, robot.x, robot.y, vecs.right[0], vecs.right[1]);
  const distanceBack = rayDistanceMeters(grid, robot.x, robot.y, vecs.back[0], vecs.back[1]);

  const cell = grid[robot.y]?.[robot.x];
  const jitterTemp = ((robot.x * 7 + robot.y * 13) % 5 - 2) * 0.15;
  const jitterGas = ((robot.x * 11 + robot.y * 3) % 7 - 3) * 0.8;

  const temperatureC = Number(((cell?.baseTemp ?? scenario.ambientTempC) + jitterTemp).toFixed(1));
  const gasPpm = Math.max(5, Math.round((cell?.baseGas ?? scenario.ambientGasPpm) + jitterGas));
  const airQualityIndex = Math.min(500, Math.round(gasPpm * 1.45 + (temperatureC > 45 ? 35 : 0)));
  const humidityPct = Math.max(
    10,
    Math.min(99, Math.round(scenario.ambientHumidityPct - (temperatureC - scenario.ambientTempC) * 0.4)),
  );

  let envCondition: SensorSnapshot['envCondition'] = 'Nominal';
  if (temperatureC >= settings.tempWarningC + 18 || gasPpm >= settings.gasWarningPpm + 90) {
    envCondition = 'Critical';
  } else if (temperatureC >= settings.tempWarningC || gasPpm >= settings.gasWarningPpm) {
    envCondition = 'Hazardous';
  } else if (temperatureC >= scenario.ambientTempC + 8 || gasPpm >= scenario.ambientGasPpm + 25) {
    envCondition = 'Elevated';
  }

  let visibleCells = 0;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const nx = robot.x + dx;
      const ny = robot.y + dy;
      if (nx >= 0 && ny >= 0 && nx < GRID_WIDTH && ny < GRID_HEIGHT) {
        visibleCells++;
      }
    }
  }

  return {
    timestamp: new Date().toISOString(),
    simulated: true,
    distanceFront,
    distanceLeft,
    distanceRight,
    distanceBack,
    temperatureC,
    gasPpm,
    airQualityIndex,
    humidityPct,
    envCondition,
    batteryPct: Number(robot.battery.toFixed(1)),
    cameraStatus: isRunning ? 'Simulated Optical + Thermal Ready' : 'Standby',
    visibleCells,
  };
}

export function revealPerceptionCone(
  grid: GridCell[][],
  robot: RobotState,
  victims: VictimRecord[],
  hazards: HazardRecord[],
): {
  newlyDetectedVictims: VictimRecord[];
  newlyDetectedHazards: HazardRecord[];
} {
  const now = new Date().toISOString();
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const nx = robot.x + dx;
      const ny = robot.y + dy;
      if (nx >= 0 && ny >= 0 && nx < GRID_WIDTH && ny < GRID_HEIGHT) {
        grid[ny][nx].explored = true;
      }
    }
  }

  const newlyDetectedVictims: VictimRecord[] = [];
  for (const v of victims) {
    if (!v.detected && Math.hypot(v.x - robot.x, v.y - robot.y) <= 2.3) {
      v.detected = true;
      v.detectedAt = now;
      v.status = 'Newly detected';
      newlyDetectedVictims.push(v);
    }
  }

  const newlyDetectedHazards: HazardRecord[] = [];
  for (const h of hazards) {
    if (!h.detected && Math.hypot(h.x - robot.x, h.y - robot.y) <= 2.6) {
      h.detected = true;
      h.detectedAt = now;
      newlyDetectedHazards.push(h);
    }
  }

  return { newlyDetectedVictims, newlyDetectedHazards };
}

export function directionBetween(from: Coord, to: Coord): Direction {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'E' : 'W';
  }
  return dy >= 0 ? 'S' : 'N';
}

export const DECISION_PHASE_LABELS = [
  'Observe environment',
  'Identify obstacles and hazards',
  'Evaluate available movements',
  'Select the best action',
  'Execute the movement',
];

const CARDINAL_MOVES: Array<{ dir: Direction; label: string; dx: number; dy: number }> = [
  { dir: 'N', label: 'Move North', dx: 0, dy: -1 },
  { dir: 'E', label: 'Move East', dx: 1, dy: 0 },
  { dir: 'S', label: 'Move South', dx: 0, dy: 1 },
  { dir: 'W', label: 'Move West', dx: -1, dy: 0 },
];

function describeCellBlockReason(type: string): string {
  switch (type) {
    case 'wall':
      return 'Rejected: perimeter or structural wall cannot be traversed.';
    case 'building':
      return 'Rejected: solid building footprint blocks robot entry.';
    case 'rubble':
      return 'Rejected: collapsed rubble obstacle detected on cell.';
    case 'restricted':
      return 'Rejected: safety exclusion zone prohibits robot entry.';
    case 'water':
      return 'Rejected: deep floodwater exceeds simulated chassis clearance.';
    default:
      return 'Rejected: cell is impassable.';
  }
}

export function buildDecisionPreview(
  grid: GridCell[][],
  robot: RobotState,
  sensors: SensorSnapshot,
  victims: VictimRecord[],
  hazards: HazardRecord[],
  settings: SimulationSettings,
  phaseIndex: DecisionPhaseIndex,
): DecisionPreview {
  const dest = robot.destination;
  const nextPlanned = robot.plannedPath.length > 1 ? robot.plannedPath[1] : null;
  const arrived = Boolean(dest && robot.x === dest.x && robot.y === dest.y);

  const nearbyObstacles: string[] = [];
  const nearbyHazards: string[] = [];
  const nearbyVictims: string[] = [];

  for (const m of CARDINAL_MOVES) {
    const nx = robot.x + m.dx;
    const ny = robot.y + m.dy;
    const cell = grid[ny]?.[nx];
    if (!cell) {
      nearbyObstacles.push(`${m.dir}: Map boundary at (${nx}, ${ny})`);
    } else if (!isCellPassable(cell.type)) {
      nearbyObstacles.push(`${m.dir}: ${cell.type.replace('_', ' ')} at (${nx}, ${ny})`);
    } else if (cell.type === 'heat_zone' || cell.type === 'gas_zone') {
      nearbyHazards.push(
        `${m.dir}: ${cell.type === 'heat_zone' ? 'High-temp zone' : 'Gas-risk zone'} at (${nx}, ${ny})`,
      );
    }
  }

  for (const h of hazards) {
    if (h.detected && Math.hypot(h.x - robot.x, h.y - robot.y) <= 2.6) {
      nearbyHazards.push(`${h.category} (${h.severity}) at (${h.x}, ${h.y})`);
    }
  }
  for (const v of victims) {
    if (v.detected && Math.hypot(v.x - robot.x, v.y - robot.y) <= 2.5) {
      nearbyVictims.push(`Simulated beacon ${v.id} at (${v.x}, ${v.y})`);
    }
  }

  const candidates: CandidateMoveEvaluation[] = CARDINAL_MOVES.map((m) => {
    const nx = robot.x + m.dx;
    const ny = robot.y + m.dy;
    const cell = grid[ny]?.[nx];

    if (!cell) {
      return {
        direction: m.dir,
        label: m.label,
        target: { x: nx, y: ny },
        cellType: 'boundary',
        allowed: false,
        selected: false,
        reason: 'Rejected: outside disaster sector grid boundary.',
        estimatedTempC: null,
        estimatedGasPpm: null,
        stepCost: null,
        heuristicToGoal: null,
        totalEstimatedCost: null,
      };
    }

    const passable = isCellPassable(cell.type);
    const stepCost = passable ? cellTraversalCost(cell, settings.hazardAvoidanceWeight) : null;
    const heuristic = dest ? Math.abs(dest.x - nx) + Math.abs(dest.y - ny) : null;
    const totalCost = stepCost !== null && heuristic !== null ? stepCost + heuristic : null;
    const isSelected = Boolean(
      !arrived &&
        robot.mode === 'autonomous' &&
        nextPlanned &&
        nextPlanned.x === nx &&
        nextPlanned.y === ny,
    );

    let reason = '';
    if (!passable) {
      reason = describeCellBlockReason(cell.type);
    } else if (arrived) {
      reason = 'Allowed, but robot has already reached the mission destination.';
    } else if (robot.mode === 'manual') {
      reason = `Allowed (${cell.type.replace('_', ' ')}). Waiting for manual operator command.`;
    } else if (isSelected) {
      if (cell.type === 'heat_zone' || cell.type === 'gas_zone') {
        reason = `Selected by A*: only feasible corridor (hazard penalty +${settings.hazardAvoidanceWeight}, f = ${totalCost}) toward (${dest?.x}, ${dest?.y}).`;
      } else {
        reason = `Selected by A*: clear ${cell.type.replace('_', ' ')} cell with lowest estimated route cost (f = ${totalCost}) toward (${dest?.x}, ${dest?.y}).`;
      }
    } else if (cell.type === 'heat_zone' || cell.type === 'gas_zone') {
      reason = `Allowed with hazard penalty (+${settings.hazardAvoidanceWeight} cost), rejected in favor of a safer or shorter A* route.`;
    } else {
      reason = `Allowed (${cell.type.replace('_', ' ')}), not selected because A* found a shorter or lower-cost path via (${nextPlanned?.x ?? '?'}, ${nextPlanned?.y ?? '?'}).`;
    }

    return {
      direction: m.dir,
      label: m.label,
      target: { x: nx, y: ny },
      cellType: cell.type,
      allowed: passable,
      selected: isSelected,
      reason,
      estimatedTempC: Number(cell.baseTemp.toFixed(1)),
      estimatedGasPpm: Math.round(cell.baseGas),
      stepCost,
      heuristicToGoal: heuristic,
      totalEstimatedCost: totalCost,
    };
  });

  let selectedType: DecisionPreview['selectedAction']['type'] = 'HOLD';
  let selectedDir: Direction | null = null;
  let nextCoord: Coord | null = null;
  let simpleReason = '';

  if (arrived && dest) {
    selectedType = 'ARRIVED';
    simpleReason = `AGNIX-R01 has arrived at destination (${dest.x}, ${dest.y}). No further movement is needed.`;
  } else if (robot.mode === 'manual') {
    selectedType = 'HOLD';
    simpleReason = `Manual mode is active at (${robot.x}, ${robot.y}). Autonomous movement is paused while waiting for operator directional input.`;
  } else if (!nextPlanned) {
    selectedType = 'BLOCKED';
    simpleReason = `All routes from (${robot.x}, ${robot.y}) to (${dest?.x ?? '?'}, ${dest?.y ?? '?'}) are blocked by obstacles or restricted cells. Operator assistance is required.`;
  } else {
    selectedType = 'MOVE';
    selectedDir = directionBetween({ x: robot.x, y: robot.y }, nextPlanned);
    nextCoord = nextPlanned;
    const chosenCandidate = candidates.find((c) => c.selected);
    const rejectedCount = candidates.filter((c) => !c.allowed).length;
    simpleReason =
      `From (${robot.x}, ${robot.y}), ${rejectedCount} adjacent direction${rejectedCount === 1 ? ' is' : 's are'} blocked. ` +
      `A* selected ${chosenCandidate?.label ?? selectedDir} to (${nextPlanned.x}, ${nextPlanned.y}) because it minimizes remaining distance (${Math.max(0, robot.plannedPath.length - 1)} steps left) while avoiding obstacles and hazards.`;
  }

  return {
    generatedAt: new Date().toISOString(),
    robotPos: { x: robot.x, y: robot.y },
    robotDirection: robot.direction,
    destination: dest,
    mode: robot.mode,
    phaseIndex,
    phaseLabels: DECISION_PHASE_LABELS,
    observations: {
      simulatedLabel: 'SIMULATED SENSOR OBSERVATIONS',
      frontClearanceM: sensors.distanceFront,
      temperatureC: sensors.temperatureC,
      gasPpm: sensors.gasPpm,
      batteryPct: Number(robot.battery.toFixed(1)),
      envCondition: sensors.envCondition,
      nearbyObstacles,
      nearbyHazards,
      nearbyVictims,
    },
    candidates,
    selectedAction: {
      type: selectedType,
      direction: selectedDir,
      nextCoord,
      simpleReason,
      algorithmUsed: 'A*',
      routeLengthSteps: Math.max(0, robot.plannedPath.length - 1),
      routeWaypoints: robot.plannedPath,
    },
  };
}

