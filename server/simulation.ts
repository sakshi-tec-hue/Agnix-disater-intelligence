import {
  clearReadAlertsInDb,
  getMissionDetailsFromDb,
  initDatabase,
  insertAlert,
  insertMissionLog,
  insertSensorReading,
  listMissions,
  loadSettings,
  markAlertReadInDb,
  persistSettings,
  resetAllDatabaseRecords,
  saveHazard,
  saveMission,
  savePerformanceRecord,
  saveRobotSnapshot,
  saveVictim,
  upsertScenario,
} from './db.ts';
import {
  buildScenarioEnvironment,
  GRID_HEIGHT,
  GRID_WIDTH,
  isCellPassable,
  SCENARIOS,
} from './scenarios.ts';
import {
  buildDecisionPreview,
  comparePathfindingAlgorithms,
  computeSensorReadings,
  directionBetween,
  revealPerceptionCone,
} from './aiEngine.ts';
import type {
  AlertCategory,
  AlertRecord,
  AlertSeverity,
  Coord,
  DecisionPhaseIndex,
  Direction,
  ExplainableDecisionLog,
  GridCell,
  HazardCategory,
  HazardRecord,
  HazardSeverity,
  MissionRecord,
  PathAlgorithmMetrics,
  PerformanceSummary,
  RobotControlMode,
  RobotState,
  RouteChangeEvent,
  ScenarioId,
  SensorSnapshot,
  SimulationRunState,
  SimulationSettings,
  SimulationSpeed,
  SimulationStatePayload,
  VictimClassification,
  VictimRecord,
} from '../src/types.ts';

const DEFAULT_SETTINGS: SimulationSettings = {
  operatorName: 'A. Sharma',
  operatorRole: 'Mission Lead · CSE Robotics Unit',
  tickIntervalMs: 550,
  batteryDrainPerMove: 0.32,
  tempWarningC: 58,
  gasWarningPpm: 150,
  lowBatteryThreshold: 20,
  hazardAvoidanceWeight: 5,
};

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export class AgniXSimulationEngine {
  private simStatus: SimulationRunState = 'idle';
  private simSpeed: SimulationSpeed = 1;
  private stepByStepMode = false;
  private decisionPhase: DecisionPhaseIndex = 3;
  private lastRouteChange: RouteChangeEvent | null = null;
  private tickCount = 0;
  private scenarioId: ScenarioId = 'earthquake';
  private grid: GridCell[][] = [];
  private robot!: RobotState;
  private victims: VictimRecord[] = [];
  private hazards: HazardRecord[] = [];
  private alerts: AlertRecord[] = [];
  private aiLogs: ExplainableDecisionLog[] = [];
  private sensorHistory: SensorSnapshot[] = [];
  private sensors!: SensorSnapshot;
  private activeMission!: MissionRecord;
  private pathComparison: PathAlgorithmMetrics[] = [];
  private performance!: PerformanceSummary;
  private settings: SimulationSettings = { ...DEFAULT_SETTINGS };
  private timer: NodeJS.Timeout | null = null;
  private listeners = new Set<(state: SimulationStatePayload) => void>();
  private lowBatteryAlerted = false;
  private envWarningCooldown = 0;

  constructor() {
    initDatabase();
    for (const s of Object.values(SCENARIOS)) {
      upsertScenario(s);
    }
    const savedSettings = loadSettings();
    if (savedSettings) {
      this.settings = { ...DEFAULT_SETTINGS, ...savedSettings };
    } else {
      persistSettings(this.settings);
    }
    this.initializeScenario('earthquake', 'Sector 4 Initial Reconnaissance', true);
  }

  public subscribe(fn: (state: SimulationStatePayload) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private broadcast(): void {
    const payload = this.getState();
    for (const fn of this.listeners) {
      fn(payload);
    }
  }

  private initializeScenario(
    scenarioId: ScenarioId,
    missionName?: string,
    autoCreateMission = true,
    customStart?: Coord,
    customDest?: Coord,
  ): void {
    this.stopTimer();
    this.simStatus = 'idle';
    this.tickCount = 0;
    this.lowBatteryAlerted = false;
    this.envWarningCooldown = 0;
    this.lastRouteChange = null;
    this.decisionPhase = this.stepByStepMode ? 0 : 3;
    this.scenarioId = scenarioId;
    const def = SCENARIOS[scenarioId];
    const start = customStart ?? { ...def.start };
    const dest = customDest ?? { ...def.defaultDestination };

    const missionId = uid('MSN');
    const env = buildScenarioEnvironment(scenarioId, missionId);
    this.grid = env.grid;
    this.victims = env.victims;
    this.hazards = env.hazards;

    // Ensure custom start & dest are passable
    if (this.grid[start.y]?.[start.x]) this.grid[start.y][start.x].type = 'safe_zone';
    if (this.grid[dest.y]?.[dest.x]) this.grid[dest.y][dest.x].type = 'safe_zone';

    this.robot = {
      id: 'AGNIX-R01',
      name: 'AGNIX-R01',
      x: start.x,
      y: start.y,
      direction: 'E',
      speed: 1.4,
      battery: 100,
      distanceTravelled: 0,
      mode: 'autonomous',
      status: 'IDLE',
      currentTask: 'Awaiting simulation start',
      destination: dest,
      navigationStatus: 'Route pre-computed via A*',
      plannedPath: [],
      connected: true,
    };

    const totalPassable = this.countPassableCells();
    this.performance = {
      missionId,
      totalExplorationTimeSec: 0,
      pathLengthSteps: 0,
      obstaclesEncountered: 0,
      exploredCellsCount: 0,
      totalPassableCells: totalPassable,
      victimsDetectedCount: 0,
      hazardsDetectedCount: 0,
      alternativePathsSelected: 0,
      averageBatteryDrain: 0,
    };

    this.activeMission = {
      id: missionId,
      name: missionName ?? `${def.name.split('—')[0].trim()} Recon`,
      scenarioId,
      robotId: this.robot.id,
      startX: start.x,
      startY: start.y,
      destX: dest.x,
      destY: dest.y,
      status: 'Ready',
      createdAt: new Date().toISOString(),
      startedAt: null,
      endedAt: null,
      durationSec: 0,
      exploredPct: 0,
      victimsDetected: 0,
      hazardsDetected: 0,
      distanceTravelled: 0,
    };

    this.alerts = [];
    this.aiLogs = [];
    this.sensorHistory = [];

    revealPerceptionCone(this.grid, this.robot, this.victims, this.hazards);
    this.recomputePaths();
    this.sensors = computeSensorReadings(this.grid, this.robot, def, this.settings, false);
    this.sensorHistory.push(this.sensors);
    this.performance.exploredCellsCount = this.countExploredPassableCells();
    this.activeMission.exploredPct = this.computeExploredPct();

    if (autoCreateMission) {
      saveMission(this.activeMission);
      for (const v of this.victims) saveVictim(v);
      for (const h of this.hazards) saveHazard(h);
      saveRobotSnapshot(
        this.robot.id,
        this.robot.status,
        this.robot.battery,
        this.robot.x,
        this.robot.y,
        this.robot.direction,
      );
      savePerformanceRecord(this.performance);
      insertSensorReading(missionId, this.sensors);
      this.logDecision(
        'Planning',
        `Loaded ${def.name} grid (${GRID_WIDTH}x${GRID_HEIGHT}) with robot at (${start.x}, ${start.y}).`,
        'Mission initialized in Ready state.',
        `Computed initial A* path (${this.robot.plannedPath.length} waypoints) to (${dest.x}, ${dest.y}).`,
        'A* minimizes Manhattan heuristic distance while penalizing high-temperature and gas hazard cells.',
      );
    }
  }

  private countPassableCells(): number {
    let count = 0;
    for (let y = 0; y < GRID_HEIGHT; y++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        if (isCellPassable(this.grid[y][x].type)) count++;
      }
    }
    return count;
  }

  private countExploredPassableCells(): number {
    let count = 0;
    for (let y = 0; y < GRID_HEIGHT; y++) {
      for (let x = 0; x < GRID_WIDTH; x++) {
        if (this.grid[y][x].explored && isCellPassable(this.grid[y][x].type)) count++;
      }
    }
    return count;
  }

  private computeExploredPct(): number {
    const total = this.countPassableCells();
    if (total === 0) return 0;
    return Number(((this.countExploredPassableCells() / total) * 100).toFixed(1));
  }

  private recomputePaths(changeTrigger?: { trigger: string; coord: Coord | null }): void {
    const prevPath = [...(this.robot.plannedPath || [])];
    const dest = this.robot.destination ?? SCENARIOS[this.scenarioId].defaultDestination;
    this.pathComparison = comparePathfindingAlgorithms(
      this.grid,
      { x: this.robot.x, y: this.robot.y },
      dest,
      this.settings.hazardAvoidanceWeight,
    );
    const astar = this.pathComparison[0];
    const newPath = astar.found ? astar.path : [];
    this.robot.plannedPath = newPath;
    if (!astar.found) {
      this.robot.navigationStatus = 'No collision-free route to target';
    } else {
      this.robot.navigationStatus = `A* route active (${astar.pathLength} steps)`;
    }

    if (changeTrigger && prevPath.length > 1) {
      const sameLength = prevPath.length === newPath.length;
      const identical =
        sameLength && prevPath.every((pt, i) => pt.x === newPath[i]?.x && pt.y === newPath[i]?.y);
      if (!identical) {
        const prevSteps = Math.max(0, prevPath.length - 1);
        const newSteps = Math.max(0, newPath.length - 1);
        const coordText = changeTrigger.coord
          ? `(${changeTrigger.coord.x}, ${changeTrigger.coord.y})`
          : 'sector';
        const reason = astar.found
          ? `${changeTrigger.trigger} at ${coordText} invalidated or increased the cost of the previous ${prevSteps}-step route. A* recalculated a safe ${newSteps}-step alternative path.`
          : `${changeTrigger.trigger} at ${coordText} blocked the previous ${prevSteps}-step route and no alternative collision-free path remains.`;
        this.lastRouteChange = {
          timestamp: new Date().toISOString(),
          trigger: changeTrigger.trigger,
          triggerCoord: changeTrigger.coord,
          reason,
          previousSteps: prevSteps,
          newSteps,
          previousPath: prevPath,
          newPath,
        };
        this.logDecision(
          'Planning',
          `Route invalidated by ${changeTrigger.trigger.toLowerCase()} at ${coordText}.`,
          `Previous ${prevSteps}-step path obstructed or penalized.`,
          astar.found
            ? `Switched to ${newSteps}-step A* detour.`
            : 'Halted planning — target unreachable.',
          reason,
        );
      }
    }
  }

  private logDecision(
    layer: ExplainableDecisionLog['layer'],
    observation: string,
    condition: string,
    decision: string,
    reason: string,
  ): void {
    const entry: ExplainableDecisionLog = {
      id: uid('LOG'),
      missionId: this.activeMission.id,
      timestamp: new Date().toISOString(),
      layer,
      observation,
      condition,
      decision,
      reason,
      robotX: this.robot.x,
      robotY: this.robot.y,
    };
    this.aiLogs.unshift(entry);
    if (this.aiLogs.length > 120) this.aiLogs.pop();
    insertMissionLog(entry);
  }

  private raiseAlert(
    category: AlertCategory,
    severity: AlertSeverity,
    location: string,
    description: string,
  ): void {
    const alert: AlertRecord = {
      id: uid('ALT'),
      missionId: this.activeMission.id,
      timestamp: new Date().toISOString(),
      category,
      location,
      description,
      severity,
      read: false,
    };
    this.alerts.unshift(alert);
    if (this.alerts.length > 100) this.alerts.pop();
    insertAlert(alert);
  }

  private startTimer(): void {
    this.stopTimer();
    const delay = Math.max(120, Math.round(this.settings.tickIntervalMs / this.simSpeed));
    this.timer = setInterval(() => this.stepSimulation(), delay);
  }

  private stopTimer(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public controlSimulation(action: 'start' | 'pause' | 'resume' | 'stop' | 'reset', speed?: SimulationSpeed): void {
    if (speed) {
      this.simSpeed = speed;
      if (this.simStatus === 'running') {
        this.startTimer();
      }
    }

    if (action === 'start' || action === 'resume') {
      if (this.robot.status === 'EMERGENCY_STOP') {
        this.robot.status = 'ACTIVE';
      }
      if (this.activeMission.status === 'Completed' || this.activeMission.status === 'Aborted') {
        this.initializeScenario(this.scenarioId);
      }
      this.stepByStepMode = false;
      this.decisionPhase = 3;
      this.simStatus = 'running';
      this.robot.status = 'ACTIVE';
      this.robot.currentTask =
        this.robot.mode === 'autonomous' ? 'Autonomous navigation & sweep' : 'Manual operator standby';
      if (!this.activeMission.startedAt) {
        this.activeMission.startedAt = new Date().toISOString();
      }
      this.activeMission.status = 'Active';
      saveMission(this.activeMission);
      this.startTimer();
      this.logDecision(
        'Operator',
        `Simulation ${action} command received at ${this.simSpeed}x speed.`,
        `Mission ${this.activeMission.id} ready for execution.`,
        'Activate simulation loop and perception sensors.',
        'Operator initiated active mission telemetry.',
      );
    } else if (action === 'pause') {
      this.simStatus = 'paused';
      this.decisionPhase = 3;
      this.robot.status = 'PAUSED';
      this.robot.currentTask = 'Paused for AI reasoning inspection';
      this.activeMission.status = 'Paused';
      saveMission(this.activeMission);
      this.stopTimer();
      this.logDecision(
        'Operator',
        'Operator pressed Pause.',
        'Simulation suspended before next movement.',
        'Hold robot position and freeze AI Decision Preview for inspection.',
        'Allows operator to inspect candidate directions and A* route prior to execution.',
      );
    } else if (action === 'stop') {
      this.simStatus = 'stopped';
      this.robot.status = 'IDLE';
      this.robot.currentTask = 'Simulation stopped';
      this.stopTimer();
      this.raiseAlert(
        'Robot stopped',
        'Medium',
        `(${this.robot.x}, ${this.robot.y})`,
        'Simulation stopped by operator command.',
      );
      this.logDecision(
        'Safety',
        'Stop command issued.',
        'Active motion halted.',
        'Set robot operational state to IDLE.',
        'Operator requested full simulation stop.',
      );
    } else if (action === 'reset') {
      this.initializeScenario(this.scenarioId);
    }

    this.sensors = computeSensorReadings(
      this.grid,
      this.robot,
      SCENARIOS[this.scenarioId],
      this.settings,
      this.simStatus === 'running',
    );
    saveRobotSnapshot(
      this.robot.id,
      this.robot.status,
      this.robot.battery,
      this.robot.x,
      this.robot.y,
      this.robot.direction,
    );
    this.broadcast();
  }

  public setStepByStepMode(enabled: boolean): void {
    this.stepByStepMode = enabled;
    if (enabled) {
      if (this.simStatus === 'running') {
        this.simStatus = 'paused';
        this.activeMission.status = 'Paused';
        saveMission(this.activeMission);
      }
      this.stopTimer();
      this.decisionPhase = 0;
      this.robot.status = 'PAUSED';
      this.robot.currentTask = 'Step-by-Step inspection mode active';
      this.logDecision(
        'Operator',
        'Enabled Step-by-Step AI Inspection mode.',
        'Continuous loop paused.',
        'Reset decision pipeline to Phase 1 (Observe environment).',
        'Operator requested manual step-by-step control over AI reasoning.',
      );
    } else {
      this.decisionPhase = 3;
    }
    this.broadcast();
  }

  public stepDecision(granularity: 'phase' | 'move'): { executedMove: boolean } {
    if (this.activeMission.status === 'Completed' || this.activeMission.status === 'Aborted') {
      return { executedMove: false };
    }
    if (!this.activeMission.startedAt) {
      this.activeMission.startedAt = new Date().toISOString();
    }
    if (this.activeMission.status === 'Ready') {
      this.activeMission.status = 'Paused';
    }
    this.stopTimer();
    this.simStatus = 'paused';

    if (granularity === 'phase' && this.decisionPhase < 4) {
      this.decisionPhase = (this.decisionPhase + 1) as DecisionPhaseIndex;
      this.broadcast();
      return { executedMove: false };
    }

    // Execute exactly one autonomous step and reset phase to 0 for next decision
    this.stepSimulation(true);
    this.decisionPhase = this.stepByStepMode ? 0 : 3;
    this.broadcast();
    return { executedMove: true };
  }

  public switchScenario(scenarioId: ScenarioId): void {
    this.initializeScenario(scenarioId);
    this.broadcast();
  }

  public setRobotMode(mode: RobotControlMode): void {
    this.robot.mode = mode;
    this.robot.currentTask =
      mode === 'autonomous' ? 'Autonomous A* navigation' : 'Manual operator control';
    this.logDecision(
      'Decision',
      `Control mode switched to ${mode.toUpperCase()}.`,
      `Operator override applied at (${this.robot.x}, ${this.robot.y}).`,
      mode === 'autonomous'
        ? 'Hand control back to hybrid AI planner.'
        : 'Suspend autonomous motion; await directional commands.',
      'Operator explicitly selected control authority mode.',
    );
    this.broadcast();
  }

  public setDestination(dest: Coord): { ok: boolean; error?: string } {
    if (!this.grid[dest.y]?.[dest.x] || !isCellPassable(this.grid[dest.y][dest.x].type)) {
      return { ok: false, error: 'Destination cell is blocked or out of bounds.' };
    }
    this.robot.destination = dest;
    this.activeMission.destX = dest.x;
    this.activeMission.destY = dest.y;
    this.recomputePaths();
    saveMission(this.activeMission);
    this.logDecision(
      'Planning',
      `New destination set to (${dest.x}, ${dest.y}).`,
      'Target coordinates updated by operator.',
      this.robot.plannedPath.length > 0
        ? `Planned ${this.robot.plannedPath.length - 1}-step A* path.`
        : 'No passable path found; awaiting clearance.',
      'Goal-based navigation layer recalculated route.',
    );
    this.broadcast();
    return { ok: true };
  }

  public manualCommand(
    command: 'forward' | 'backward' | 'left' | 'right' | 'stop' | 'emergency_stop',
  ): { ok: boolean; message: string } {
    if (command === 'emergency_stop') {
      this.simStatus = 'stopped';
      this.stopTimer();
      this.robot.status = 'EMERGENCY_STOP';
      this.robot.currentTask = 'EMERGENCY STOP ENGAGED';
      this.robot.navigationStatus = 'Halted by Emergency Stop';
      this.raiseAlert(
        'Robot stopped',
        'Critical',
        `(${this.robot.x}, ${this.robot.y})`,
        'Emergency STOP triggered by operator.',
      );
      this.logDecision(
        'Safety',
        'Emergency STOP trigger activated.',
        'Highest-priority safety override condition.',
        'Immediately cut drive output and freeze simulation loop.',
        'Safety protocol overrides all autonomous and manual motion.',
      );
      saveRobotSnapshot(
        this.robot.id,
        this.robot.status,
        this.robot.battery,
        this.robot.x,
        this.robot.y,
        this.robot.direction,
      );
      this.broadcast();
      return { ok: true, message: 'Emergency STOP activated.' };
    }

    if (command === 'stop') {
      this.robot.status = 'PAUSED';
      this.robot.currentTask = 'Manual hold';
      this.logDecision(
        'Operator',
        'Manual Stop issued.',
        'Robot halted in place.',
        'Zero velocity maintained.',
        'Operator stopped manual motion.',
      );
      this.broadcast();
      return { ok: true, message: 'Robot stopped.' };
    }

    if (this.robot.status === 'EMERGENCY_STOP') {
      this.robot.status = 'ACTIVE';
    }

    if (this.robot.battery <= 0.5) {
      return { ok: false, message: 'Battery depleted. Reset simulation to recharge.' };
    }

    let nx = this.robot.x;
    let ny = this.robot.y;
    let nextDir: Direction = this.robot.direction;

    const dirVec: Record<Direction, [number, number]> = {
      N: [0, -1],
      E: [1, 0],
      S: [0, 1],
      W: [-1, 0],
    };

    if (command === 'forward') {
      const [dx, dy] = dirVec[this.robot.direction];
      nx += dx;
      ny += dy;
    } else if (command === 'backward') {
      const [dx, dy] = dirVec[this.robot.direction];
      nx -= dx;
      ny -= dy;
    } else if (command === 'left') {
      const order: Direction[] = ['N', 'W', 'S', 'E'];
      nextDir = order[(order.indexOf(this.robot.direction) + 1) % 4];
      const [dx, dy] = dirVec[nextDir];
      nx += dx;
      ny += dy;
    } else if (command === 'right') {
      const order: Direction[] = ['N', 'E', 'S', 'W'];
      nextDir = order[(order.indexOf(this.robot.direction) + 1) % 4];
      const [dx, dy] = dirVec[nextDir];
      nx += dx;
      ny += dy;
    }

    this.robot.direction = nextDir;

    if (!this.grid[ny]?.[nx] || !isCellPassable(this.grid[ny][nx].type)) {
      this.performance.obstaclesEncountered++;
      this.robot.status = 'AVOIDING';
      this.robot.navigationStatus = `Collision prevented at (${nx}, ${ny})`;
      this.raiseAlert(
        'Obstacle encountered',
        'Medium',
        `(${nx}, ${ny})`,
        `Manual move blocked by ${this.grid[ny]?.[nx]?.type ?? 'boundary'} at (${nx}, ${ny}).`,
      );
      this.logDecision(
        'Safety',
        `Obstacle or boundary detected at (${nx}, ${ny}).`,
        'Impassable cell ahead in manual control.',
        'Block movement and preserve robot position.',
        'Collision prevention rule prohibits traversing walls, rubble, buildings, or deep water.',
      );
      savePerformanceRecord(this.performance);
      this.broadcast();
      return { ok: false, message: `Blocked at (${nx}, ${ny}) — collision prevented.` };
    }

    this.applyRobotMove(nx, ny, nextDir);
    this.robot.mode = 'manual';
    this.robot.status = 'ACTIVE';
    this.robot.currentTask = `Manual drive (${command})`;
    this.recomputePaths();
    this.broadcast();
    return { ok: true, message: `Moved to (${nx}, ${ny}).` };
  }

  private applyRobotMove(nx: number, ny: number, dir: Direction): void {
    this.robot.x = nx;
    this.robot.y = ny;
    this.robot.direction = dir;
    this.robot.distanceTravelled = Number((this.robot.distanceTravelled + 1.5).toFixed(1));
    this.robot.battery = Math.max(0, Number((this.robot.battery - this.settings.batteryDrainPerMove).toFixed(2)));
    this.performance.pathLengthSteps++;
    this.activeMission.distanceTravelled = this.robot.distanceTravelled;

    const { newlyDetectedVictims, newlyDetectedHazards } = revealPerceptionCone(
      this.grid,
      this.robot,
      this.victims,
      this.hazards,
    );

    for (const v of newlyDetectedVictims) {
      saveVictim(v);
      this.activeMission.victimsDetected++;
      this.performance.victimsDetectedCount++;
      this.raiseAlert(
        'Possible victim detected',
        'High',
        `(${v.x}, ${v.y})`,
        `Simulated victim beacon identified at (${v.x}, ${v.y}) with ${v.confidence}% simulated confidence.`,
      );
      this.logDecision(
        'Perception',
        `Simulated victim signature picked up at (${v.x}, ${v.y}) via ${v.signalSource}.`,
        'Unrecorded victim marker inside 2.3-cell perception radius.',
        'Record detection, mark coordinates on map, and notify operator.',
        'Perception layer prioritizes flagging potential victims for operator assessment.',
      );
    }

    for (const h of newlyDetectedHazards) {
      saveHazard(h);
      this.activeMission.hazardsDetected++;
      this.performance.hazardsDetectedCount++;
      this.raiseAlert(
        'Hazard detected',
        h.severity === 'High' ? 'High' : 'Medium',
        `(${h.x}, ${h.y})`,
        `${h.category} (${h.severity}) identified at (${h.x}, ${h.y}).`,
      );
      this.logDecision(
        'Perception',
        `Environmental scan flagged ${h.category} at (${h.x}, ${h.y}).`,
        `Severity rated ${h.severity}.`,
        `Log hazard zone and apply precaution: ${h.precaution}`,
        'Safety condition requires hazard registration and weighted routing.',
      );
    }

    this.sensors = computeSensorReadings(
      this.grid,
      this.robot,
      SCENARIOS[this.scenarioId],
      this.settings,
      this.simStatus === 'running',
    );
    this.sensorHistory.push(this.sensors);
    if (this.sensorHistory.length > 60) this.sensorHistory.shift();
    insertSensorReading(this.activeMission.id, this.sensors);

    if (this.envWarningCooldown > 0) this.envWarningCooldown--;
    if (
      this.envWarningCooldown === 0 &&
      (this.sensors.temperatureC >= this.settings.tempWarningC ||
        this.sensors.gasPpm >= this.settings.gasWarningPpm)
    ) {
      this.envWarningCooldown = 6;
      this.raiseAlert(
        'Sensor simulation warning',
        this.sensors.envCondition === 'Critical' ? 'Critical' : 'High',
        `(${this.robot.x}, ${this.robot.y})`,
        `Elevated simulated telemetry: ${this.sensors.temperatureC}°C, ${this.sensors.gasPpm} ppm.`,
      );
    }

    if (!this.lowBatteryAlerted && this.robot.battery <= this.settings.lowBatteryThreshold) {
      this.lowBatteryAlerted = true;
      this.robot.status = 'LOW_BATTERY';
      this.raiseAlert(
        'Battery low',
        'High',
        `(${this.robot.x}, ${this.robot.y})`,
        `Simulated battery dropped to ${this.robot.battery.toFixed(1)}%.`,
      );
      this.logDecision(
        'Safety',
        `Battery telemetry at ${this.robot.battery.toFixed(1)}%.`,
        `Below configured ${this.settings.lowBatteryThreshold}% threshold.`,
        'Flag low-battery alert and recommend mission wrap-up.',
        'Power reserve rule prevents stranding autonomous unit.',
      );
    }

    this.performance.exploredCellsCount = this.countExploredPassableCells();
    this.activeMission.exploredPct = this.computeExploredPct();
    this.performance.averageBatteryDrain = Number(
      ((100 - this.robot.battery) / Math.max(1, this.performance.pathLengthSteps)).toFixed(3),
    );
    saveRobotSnapshot(
      this.robot.id,
      this.robot.status,
      this.robot.battery,
      this.robot.x,
      this.robot.y,
      this.robot.direction,
    );
    saveMission(this.activeMission);
    savePerformanceRecord(this.performance);
  }

  private stepSimulation(forceSingleStep = false): void {
    if (!forceSingleStep && this.simStatus !== 'running') return;
    this.tickCount++;
    this.activeMission.durationSec += 1;
    this.performance.totalExplorationTimeSec = this.activeMission.durationSec;

    if (this.robot.battery <= 0.5) {
      this.simStatus = 'stopped';
      this.stopTimer();
      this.robot.status = 'LOW_BATTERY';
      this.robot.currentTask = 'Battery depleted — halted';
      this.broadcast();
      return;
    }

    if (this.robot.mode === 'manual') {
      // Update sensor reading in place without autonomous movement
      this.sensors = computeSensorReadings(
        this.grid,
        this.robot,
        SCENARIOS[this.scenarioId],
        this.settings,
        true,
      );
      this.sensorHistory.push(this.sensors);
      if (this.sensorHistory.length > 60) this.sensorHistory.shift();
      saveMission(this.activeMission);
      this.broadcast();
      return;
    }

    // Autonomous AI Agent loop
    const dest = this.robot.destination ?? SCENARIOS[this.scenarioId].defaultDestination;
    if (this.robot.x === dest.x && this.robot.y === dest.y) {
      this.completeActiveMission();
      return;
    }

    // Check if current planned path is valid and next step is passable
    let nextStep = this.robot.plannedPath[1];
    if (!nextStep || !isCellPassable(this.grid[nextStep.y]?.[nextStep.x]?.type ?? 'wall')) {
      if (nextStep) {
        this.performance.obstaclesEncountered++;
        this.performance.alternativePathsSelected++;
        this.raiseAlert(
          'Obstacle encountered',
          'Medium',
          `(${nextStep.x}, ${nextStep.y})`,
          `Autonomous unit detected blockage at (${nextStep.x}, ${nextStep.y}); calculating detour.`,
        );
      }
      this.recomputePaths(
        nextStep
          ? { trigger: 'Path obstacle', coord: { x: nextStep.x, y: nextStep.y } }
          : undefined,
      );
      nextStep = this.robot.plannedPath[1];
    } else {
      // Refresh comparison cleanly every step
      this.recomputePaths();
      nextStep = this.robot.plannedPath[1];
    }

    if (!nextStep) {
      this.robot.status = 'AVOIDING';
      this.robot.currentTask = 'Blocked — operator assistance required';
      this.robot.navigationStatus = 'All routes to destination obstructed';
      this.raiseAlert(
        'Navigation blocked',
        'Critical',
        `(${this.robot.x}, ${this.robot.y})`,
        `No valid A* route from (${this.robot.x}, ${this.robot.y}) to (${dest.x}, ${dest.y}).`,
      );
      this.logDecision(
        'Decision',
        `A* search returned zero valid paths to (${dest.x}, ${dest.y}).`,
        'Target unreachable due to surrounding obstacles.',
        'Halt unit and request operator assistance.',
        'Cannot violate collision prevention constraints.',
      );
      this.simStatus = 'paused';
      this.stopTimer();
      saveMission(this.activeMission);
      savePerformanceRecord(this.performance);
      this.broadcast();
      return;
    }

    const fromX = this.robot.x;
    const fromY = this.robot.y;
    const dir = directionBetween({ x: fromX, y: fromY }, nextStep);
    this.robot.status = forceSingleStep ? 'PAUSED' : 'ACTIVE';
    this.robot.currentTask = `Navigating to (${dest.x}, ${dest.y})`;
    this.applyRobotMove(nextStep.x, nextStep.y, dir);
    this.recomputePaths();

    this.logDecision(
      'Decision',
      `From (${fromX}, ${fromY}): clearance ${this.sensors.distanceFront}m, temp ${this.sensors.temperatureC}°C, gas ${this.sensors.gasPpm} ppm.`,
      `Cell (${nextStep.x}, ${nextStep.y}) verified passable along ${dir} heading.`,
      `Move ${dir} to (${nextStep.x}, ${nextStep.y}).`,
      `A* selected (${nextStep.x}, ${nextStep.y}) as lowest-cost next step (${Math.max(0, this.robot.plannedPath.length - 1)} steps remaining).`,
    );

    if (this.robot.x === dest.x && this.robot.y === dest.y) {
      this.completeActiveMission();
      return;
    }

    this.broadcast();
  }

  private completeActiveMission(): void {
    this.simStatus = 'stopped';
    this.stopTimer();
    this.robot.status = 'COMPLETED';
    this.robot.currentTask = 'Destination reached — mission complete';
    this.robot.navigationStatus = 'Arrived at target sector';
    this.activeMission.status = 'Completed';
    this.activeMission.endedAt = new Date().toISOString();
    saveMission(this.activeMission);
    savePerformanceRecord(this.performance);
    saveRobotSnapshot(
      this.robot.id,
      this.robot.status,
      this.robot.battery,
      this.robot.x,
      this.robot.y,
      this.robot.direction,
    );
    this.raiseAlert(
      'Mission completed',
      'Low',
      `(${this.robot.x}, ${this.robot.y})`,
      `Mission "${this.activeMission.name}" completed. Explored ${this.activeMission.exploredPct}% of passable sector.`,
    );
    this.logDecision(
      'Decision',
      `Robot reached target coordinates (${this.robot.x}, ${this.robot.y}).`,
      'Destination arrival criteria satisfied.',
      'Mark mission Completed and persist performance records.',
      'All navigation objectives achieved safely.',
    );
    this.broadcast();
  }

  public editMapCell(
    x: number,
    y: number,
    tool: 'obstacle' | 'victim' | 'hazard' | 'clear',
    hazardCategory: HazardCategory = 'Structural blockage',
    hazardSeverity: HazardSeverity = 'High',
  ): { ok: boolean; message: string } {
    if (x <= 0 || y <= 0 || x >= GRID_WIDTH - 1 || y >= GRID_HEIGHT - 1) {
      return { ok: false, error: 'Perimeter boundary cannot be modified.' } as unknown as {
        ok: boolean;
        message: string;
      };
    }
    if (x === this.robot.x && y === this.robot.y) {
      return { ok: false, message: 'Cannot place obstacle directly on robot cell.' };
    }

    if (tool === 'obstacle') {
      this.grid[y][x].type = 'rubble';
      this.grid[y][x].label = 'Operator Obstacle';
      this.performance.alternativePathsSelected++;
      this.logDecision(
        'Operator',
        `Operator placed simulated obstacle at (${x}, ${y}).`,
        'Grid topology modified.',
        'Recalculate A* route around obstacle.',
        'Map change requires immediate path verification.',
      );
    } else if (tool === 'clear') {
      this.grid[y][x].type = 'road';
      this.grid[y][x].label = undefined;
      this.grid[y][x].baseTemp = SCENARIOS[this.scenarioId].ambientTempC;
      this.grid[y][x].baseGas = SCENARIOS[this.scenarioId].ambientGasPpm;
    } else if (tool === 'victim') {
      const v: VictimRecord = {
        id: uid('VIC'),
        missionId: this.activeMission.id,
        scenarioId: this.scenarioId,
        x,
        y,
        detected: Math.hypot(x - this.robot.x, y - this.robot.y) <= 2.3,
        detectedAt: Math.hypot(x - this.robot.x, y - this.robot.y) <= 2.3 ? new Date().toISOString() : null,
        confidence: 90.5,
        status: 'Newly detected',
        notes: 'Added via Disaster Map editor',
        simulated: true,
        signalSource: 'Simulated Operator Marker',
      };
      this.victims.push(v);
      saveVictim(v);
      if (v.detected) {
        this.activeMission.victimsDetected++;
        this.performance.victimsDetectedCount++;
      }
    } else if (tool === 'hazard') {
      if (hazardCategory === 'High-temperature zone') {
        this.grid[y][x].type = 'heat_zone';
        this.grid[y][x].baseTemp = SCENARIOS[this.scenarioId].ambientTempC + 48;
      } else if (hazardCategory === 'Gas-risk zone') {
        this.grid[y][x].type = 'gas_zone';
        this.grid[y][x].baseGas = SCENARIOS[this.scenarioId].ambientGasPpm + 180;
      } else if (hazardCategory === 'Restricted area') {
        this.grid[y][x].type = 'restricted';
      } else if (hazardCategory === 'Flood water risk') {
        this.grid[y][x].type = 'water';
      } else {
        this.grid[y][x].type = 'rubble';
      }
      const h: HazardRecord = {
        id: uid('HAZ'),
        missionId: this.activeMission.id,
        scenarioId: this.scenarioId,
        x,
        y,
        category: hazardCategory,
        severity: hazardSeverity,
        detected: true,
        detectedAt: new Date().toISOString(),
        status: 'Active',
        precaution: 'Operator-configured hazard; follow avoidance weight.',
        notes: 'Added via Disaster Map editor',
        simulated: true,
      };
      this.hazards.push(h);
      saveHazard(h);
      this.activeMission.hazardsDetected++;
      this.performance.hazardsDetectedCount++;
    }

    const triggerLabel =
      tool === 'obstacle'
        ? 'Obstacle placed'
        : tool === 'hazard'
          ? `Hazard (${hazardCategory}) added`
          : tool === 'clear'
            ? 'Cell cleared'
            : 'Map updated';
    this.recomputePaths({ trigger: triggerLabel, coord: { x, y } });
    saveMission(this.activeMission);
    savePerformanceRecord(this.performance);
    this.broadcast();
    return { ok: true, message: `Updated map cell (${x}, ${y}).` };
  }

  public updateVictim(id: string, status?: VictimClassification, notes?: string): VictimRecord | null {
    const v = this.victims.find((item) => item.id === id);
    if (!v) return null;
    if (status) v.status = status;
    if (notes !== undefined) v.notes = notes;
    saveVictim(v);
    this.broadcast();
    return v;
  }

  public updateHazard(
    id: string,
    status?: 'Active' | 'Monitoring' | 'Reviewed',
    notes?: string,
  ): HazardRecord | null {
    const h = this.hazards.find((item) => item.id === id);
    if (!h) return null;
    if (status) h.status = status;
    if (notes !== undefined) h.notes = notes;
    saveHazard(h);
    this.broadcast();
    return h;
  }

  public markAlertRead(id: string): void {
    const a = this.alerts.find((item) => item.id === id);
    if (a) a.read = true;
    markAlertReadInDb(id);
    this.broadcast();
  }

  public clearReadAlerts(): void {
    this.alerts = this.alerts.filter((a) => !a.read);
    clearReadAlertsInDb(this.activeMission.id);
    this.broadcast();
  }

  public createMission(input: {
    name: string;
    scenarioId: ScenarioId;
    startX: number;
    startY: number;
    destX: number;
    destY: number;
    autoStart?: boolean;
  }): MissionRecord {
    this.initializeScenario(
      input.scenarioId,
      input.name.trim() || 'Custom Rescue Mission',
      true,
      { x: input.startX, y: input.startY },
      { x: input.destX, y: input.destY },
    );
    if (input.autoStart) {
      this.controlSimulation('start');
    } else {
      this.broadcast();
    }
    return this.activeMission;
  }

  public missionAction(
    missionId: string,
    action: 'start' | 'pause' | 'resume' | 'complete' | 'abort',
  ): { ok: boolean } {
    if (missionId !== this.activeMission.id) {
      return { ok: false };
    }
    if (action === 'start' || action === 'resume') {
      this.controlSimulation(action);
    } else if (action === 'pause') {
      this.controlSimulation('pause');
    } else if (action === 'complete') {
      this.completeActiveMission();
    } else if (action === 'abort') {
      this.simStatus = 'stopped';
      this.stopTimer();
      this.robot.status = 'IDLE';
      this.robot.currentTask = 'Mission aborted by operator';
      this.activeMission.status = 'Aborted';
      this.activeMission.endedAt = new Date().toISOString();
      saveMission(this.activeMission);
      savePerformanceRecord(this.performance);
      this.logDecision(
        'Operator',
        `Mission ${this.activeMission.id} aborted.`,
        'Operator terminated mission early.',
        'Halt robot and archive mission state.',
        'Manual mission abort invoked.',
      );
      this.broadcast();
    }
    return { ok: true };
  }

  public compareAlgorithms(start?: Coord, goal?: Coord): PathAlgorithmMetrics[] {
    const s = start ?? { x: this.robot.x, y: this.robot.y };
    const g = goal ?? this.robot.destination ?? SCENARIOS[this.scenarioId].defaultDestination;
    this.pathComparison = comparePathfindingAlgorithms(
      this.grid,
      s,
      g,
      this.settings.hazardAvoidanceWeight,
    );
    this.broadcast();
    return this.pathComparison;
  }

  public updateSettings(partial: Partial<SimulationSettings>): SimulationSettings {
    this.settings = { ...this.settings, ...partial };
    persistSettings(this.settings);
    this.recomputePaths();
    if (this.simStatus === 'running') {
      this.startTimer();
    }
    this.broadcast();
    return this.settings;
  }

  public resetDatabase(): void {
    resetAllDatabaseRecords();
    this.initializeScenario('earthquake', 'Sector 4 Initial Reconnaissance', true);
    this.broadcast();
  }

  public getAllMissions(): MissionRecord[] {
    return listMissions();
  }

  public getMissionDetails(id: string) {
    return getMissionDetailsFromDb(id);
  }

  public getState(): SimulationStatePayload {
    const decisionPreview = buildDecisionPreview(
      this.grid,
      this.robot,
      this.sensors,
      this.victims,
      this.hazards,
      this.settings,
      this.decisionPhase,
    );

    return {
      simStatus: this.simStatus,
      simSpeed: this.simSpeed,
      stepByStepMode: this.stepByStepMode,
      tickCount: this.tickCount,
      scenario: SCENARIOS[this.scenarioId],
      gridWidth: GRID_WIDTH,
      gridHeight: GRID_HEIGHT,
      grid: this.grid,
      robot: this.robot,
      sensors: this.sensors,
      sensorHistory: this.sensorHistory,
      activeMission: this.activeMission,
      victims: this.victims,
      hazards: this.hazards,
      alerts: this.alerts,
      aiLogs: this.aiLogs,
      pathComparison: this.pathComparison,
      performance: this.performance,
      settings: this.settings,
      decisionPreview,
      lastRouteChange: this.lastRouteChange,
    };
  }
}
