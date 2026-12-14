export type NavSection =
  | 'overview'
  | 'live'
  | 'map'
  | 'control'
  | 'victims'
  | 'hazards'
  | 'sensors'
  | 'missions'
  | 'ai'
  | 'analytics'
  | 'history'
  | 'settings';

export type ScenarioId = 'earthquake' | 'fire' | 'flood';

export type CellType =
  | 'road'
  | 'building'
  | 'wall'
  | 'rubble'
  | 'safe_zone'
  | 'water'
  | 'heat_zone'
  | 'gas_zone'
  | 'restricted';

export type Direction = 'N' | 'E' | 'S' | 'W';

export type RobotControlMode = 'autonomous' | 'manual';

export type RobotOpStatus =
  | 'IDLE'
  | 'ACTIVE'
  | 'AVOIDING'
  | 'PAUSED'
  | 'EMERGENCY_STOP'
  | 'LOW_BATTERY'
  | 'COMPLETED';

export type SimulationRunState = 'idle' | 'running' | 'paused' | 'stopped';

export type SimulationSpeed = 0.5 | 1 | 2 | 4;

export type VictimClassification =
  | 'Newly detected'
  | 'Pending assessment'
  | 'Reviewed'
  | 'Location recorded';

export type HazardSeverity = 'Low' | 'Medium' | 'High';

export type HazardCategory =
  | 'High-temperature zone'
  | 'Gas-risk zone'
  | 'Structural blockage'
  | 'Restricted area'
  | 'Flood water risk';

export type MissionStatus =
  | 'Created'
  | 'Ready'
  | 'Active'
  | 'Paused'
  | 'Completed'
  | 'Aborted';

export type AlertSeverity = 'Low' | 'Medium' | 'High' | 'Critical';

export type AlertCategory =
  | 'Possible victim detected'
  | 'Hazard detected'
  | 'Obstacle encountered'
  | 'Navigation blocked'
  | 'Battery low'
  | 'Robot stopped'
  | 'Mission completed'
  | 'Sensor simulation warning';

export interface Coord {
  x: number;
  y: number;
}

export interface GridCell {
  x: number;
  y: number;
  type: CellType;
  explored: boolean;
  elevation: number;
  baseTemp: number;
  baseGas: number;
  label?: string;
}

export interface RobotState {
  id: string;
  name: string;
  x: number;
  y: number;
  direction: Direction;
  speed: number;
  battery: number;
  distanceTravelled: number;
  mode: RobotControlMode;
  status: RobotOpStatus;
  currentTask: string;
  destination: Coord | null;
  navigationStatus: string;
  plannedPath: Coord[];
  connected: boolean;
}

export interface SensorSnapshot {
  timestamp: string;
  simulated: true;
  distanceFront: number;
  distanceLeft: number;
  distanceRight: number;
  distanceBack: number;
  temperatureC: number;
  gasPpm: number;
  airQualityIndex: number;
  humidityPct: number;
  envCondition: 'Nominal' | 'Elevated' | 'Hazardous' | 'Critical';
  batteryPct: number;
  cameraStatus: 'Simulated Optical + Thermal Ready' | 'Paused' | 'Standby';
  visibleCells: number;
}

export interface VictimRecord {
  id: string;
  missionId: string;
  scenarioId: ScenarioId;
  x: number;
  y: number;
  detected: boolean;
  detectedAt: string | null;
  confidence: number;
  status: VictimClassification;
  notes: string;
  simulated: true;
  signalSource: string;
}

export interface HazardRecord {
  id: string;
  missionId: string;
  scenarioId: ScenarioId;
  x: number;
  y: number;
  category: HazardCategory;
  severity: HazardSeverity;
  detected: boolean;
  detectedAt: string | null;
  status: 'Active' | 'Monitoring' | 'Reviewed';
  precaution: string;
  notes: string;
  simulated: true;
}

export interface MissionRecord {
  id: string;
  name: string;
  scenarioId: ScenarioId;
  robotId: string;
  startX: number;
  startY: number;
  destX: number;
  destY: number;
  status: MissionStatus;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  durationSec: number;
  exploredPct: number;
  victimsDetected: number;
  hazardsDetected: number;
  distanceTravelled: number;
}

export interface AlertRecord {
  id: string;
  missionId: string;
  timestamp: string;
  category: AlertCategory;
  location: string;
  description: string;
  severity: AlertSeverity;
  read: boolean;
}

export interface ExplainableDecisionLog {
  id: string;
  missionId: string;
  timestamp: string;
  layer: 'Perception' | 'Decision' | 'Planning' | 'Safety' | 'Operator';
  observation: string;
  condition: string;
  decision: string;
  reason: string;
  robotX: number;
  robotY: number;
}

export interface PathAlgorithmMetrics {
  algorithm: 'A*' | 'BFS' | 'Dijkstra';
  found: boolean;
  pathLength: number;
  nodesExpanded: number;
  executionMs: number;
  totalCost: number;
  path: Coord[];
}

export interface ScenarioDefinition {
  id: ScenarioId;
  name: string;
  subtitle: string;
  description: string;
  ambientTempC: number;
  ambientGasPpm: number;
  ambientHumidityPct: number;
  start: Coord;
  defaultDestination: Coord;
}

export interface SimulationSettings {
  operatorName: string;
  operatorRole: string;
  tickIntervalMs: number;
  batteryDrainPerMove: number;
  tempWarningC: number;
  gasWarningPpm: number;
  lowBatteryThreshold: number;
  hazardAvoidanceWeight: number;
}

export interface PerformanceSummary {
  missionId: string;
  totalExplorationTimeSec: number;
  pathLengthSteps: number;
  obstaclesEncountered: number;
  exploredCellsCount: number;
  totalPassableCells: number;
  victimsDetectedCount: number;
  hazardsDetectedCount: number;
  alternativePathsSelected: number;
  averageBatteryDrain: number;
}

export type DecisionPhaseIndex = 0 | 1 | 2 | 3 | 4;

export interface CandidateMoveEvaluation {
  direction: Direction;
  label: string;
  target: Coord;
  cellType: string;
  allowed: boolean;
  selected: boolean;
  reason: string;
  estimatedTempC: number | null;
  estimatedGasPpm: number | null;
  stepCost: number | null;
  heuristicToGoal: number | null;
  totalEstimatedCost: number | null;
}

export interface RouteChangeEvent {
  timestamp: string;
  trigger: string;
  triggerCoord: Coord | null;
  reason: string;
  previousSteps: number;
  newSteps: number;
  previousPath: Coord[];
  newPath: Coord[];
}

export interface DecisionPreview {
  generatedAt: string;
  robotPos: Coord;
  robotDirection: Direction;
  destination: Coord | null;
  mode: RobotControlMode;
  phaseIndex: DecisionPhaseIndex;
  phaseLabels: string[];
  observations: {
    simulatedLabel: 'SIMULATED SENSOR OBSERVATIONS';
    frontClearanceM: number;
    temperatureC: number;
    gasPpm: number;
    batteryPct: number;
    envCondition: string;
    nearbyObstacles: string[];
    nearbyHazards: string[];
    nearbyVictims: string[];
  };
  candidates: CandidateMoveEvaluation[];
  selectedAction: {
    type: 'MOVE' | 'HOLD' | 'ARRIVED' | 'BLOCKED';
    direction: Direction | null;
    nextCoord: Coord | null;
    simpleReason: string;
    algorithmUsed: 'A*';
    routeLengthSteps: number;
    routeWaypoints: Coord[];
  };
}

export interface SimulationStatePayload {
  simStatus: SimulationRunState;
  simSpeed: SimulationSpeed;
  stepByStepMode: boolean;
  tickCount: number;
  scenario: ScenarioDefinition;
  gridWidth: number;
  gridHeight: number;
  grid: GridCell[][];
  robot: RobotState;
  sensors: SensorSnapshot;
  sensorHistory: SensorSnapshot[];
  activeMission: MissionRecord;
  victims: VictimRecord[];
  hazards: HazardRecord[];
  alerts: AlertRecord[];
  aiLogs: ExplainableDecisionLog[];
  pathComparison: PathAlgorithmMetrics[];
  performance: PerformanceSummary;
  settings: SimulationSettings;
  decisionPreview: DecisionPreview;
  lastRouteChange: RouteChangeEvent | null;
}
