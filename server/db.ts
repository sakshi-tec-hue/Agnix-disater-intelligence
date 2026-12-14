import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import type {
  AlertRecord,
  ExplainableDecisionLog,
  HazardRecord,
  MissionRecord,
  PerformanceSummary,
  ScenarioDefinition,
  SensorSnapshot,
  SimulationSettings,
  VictimRecord,
} from '../src/types.ts';

const DB_PATH = path.resolve(process.cwd(), 'agnix.db');

export const db = new DatabaseSync(DB_PATH);

export function initDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS robots (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      model TEXT NOT NULL,
      status TEXT NOT NULL,
      battery REAL NOT NULL,
      x INTEGER NOT NULL,
      y INTEGER NOT NULL,
      direction TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS disaster_scenarios (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      description TEXT NOT NULL,
      ambient_temp_c REAL NOT NULL,
      ambient_gas_ppm REAL NOT NULL,
      ambient_humidity_pct REAL NOT NULL,
      start_x INTEGER NOT NULL,
      start_y INTEGER NOT NULL,
      dest_x INTEGER NOT NULL,
      dest_y INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS missions (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      scenario_id TEXT NOT NULL,
      robot_id TEXT NOT NULL,
      start_x INTEGER NOT NULL,
      start_y INTEGER NOT NULL,
      dest_x INTEGER NOT NULL,
      dest_y INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      started_at TEXT,
      ended_at TEXT,
      duration_sec INTEGER NOT NULL DEFAULT 0,
      explored_pct REAL NOT NULL DEFAULT 0,
      victims_detected INTEGER NOT NULL DEFAULT 0,
      hazards_detected INTEGER NOT NULL DEFAULT 0,
      distance_travelled REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS victim_detections (
      id TEXT PRIMARY KEY,
      mission_id TEXT NOT NULL,
      scenario_id TEXT NOT NULL,
      x INTEGER NOT NULL,
      y INTEGER NOT NULL,
      detected INTEGER NOT NULL DEFAULT 0,
      detected_at TEXT,
      confidence REAL NOT NULL,
      status TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      signal_source TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hazard_detections (
      id TEXT PRIMARY KEY,
      mission_id TEXT NOT NULL,
      scenario_id TEXT NOT NULL,
      x INTEGER NOT NULL,
      y INTEGER NOT NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL,
      detected INTEGER NOT NULL DEFAULT 0,
      detected_at TEXT,
      status TEXT NOT NULL,
      precaution TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS sensor_readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mission_id TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      distance_front REAL NOT NULL,
      distance_left REAL NOT NULL,
      distance_right REAL NOT NULL,
      distance_back REAL NOT NULL,
      temperature_c REAL NOT NULL,
      gas_ppm REAL NOT NULL,
      air_quality_index REAL NOT NULL,
      humidity_pct REAL NOT NULL,
      env_condition TEXT NOT NULL,
      battery_pct REAL NOT NULL,
      camera_status TEXT NOT NULL,
      visible_cells INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id TEXT PRIMARY KEY,
      mission_id TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      category TEXT NOT NULL,
      location TEXT NOT NULL,
      description TEXT NOT NULL,
      severity TEXT NOT NULL,
      read INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS mission_logs (
      id TEXT PRIMARY KEY,
      mission_id TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      layer TEXT NOT NULL,
      observation TEXT NOT NULL,
      condition TEXT NOT NULL,
      decision TEXT NOT NULL,
      reason TEXT NOT NULL,
      robot_x INTEGER NOT NULL,
      robot_y INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS performance_records (
      mission_id TEXT PRIMARY KEY,
      total_exploration_time_sec INTEGER NOT NULL,
      path_length_steps INTEGER NOT NULL,
      obstacles_encountered INTEGER NOT NULL,
      explored_cells_count INTEGER NOT NULL,
      total_passable_cells INTEGER NOT NULL,
      victims_detected_count INTEGER NOT NULL,
      hazards_detected_count INTEGER NOT NULL,
      alternative_paths_selected INTEGER NOT NULL,
      average_battery_drain REAL NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const now = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO robots (id, name, model, status, battery, x, y, direction, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('AGNIX-R01', 'AGNIX-R01', 'AgniX Tracked SAR-Sim v1', 'IDLE', 100, 1, 1, 'E', now);
}

export function upsertScenario(s: ScenarioDefinition): void {
  db.prepare(`
    INSERT OR REPLACE INTO disaster_scenarios
    (id, name, subtitle, description, ambient_temp_c, ambient_gas_ppm, ambient_humidity_pct, start_x, start_y, dest_x, dest_y)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    s.id,
    s.name,
    s.subtitle,
    s.description,
    s.ambientTempC,
    s.ambientGasPpm,
    s.ambientHumidityPct,
    s.start.x,
    s.start.y,
    s.defaultDestination.x,
    s.defaultDestination.y,
  );
}

export function saveRobotSnapshot(
  id: string,
  status: string,
  battery: number,
  x: number,
  y: number,
  direction: string,
): void {
  db.prepare(`
    UPDATE robots SET status = ?, battery = ?, x = ?, y = ?, direction = ?, updated_at = ?
    WHERE id = ?
  `).run(status, battery, x, y, direction, new Date().toISOString(), id);
}

export function saveMission(m: MissionRecord): void {
  db.prepare(`
    INSERT OR REPLACE INTO missions
    (id, name, scenario_id, robot_id, start_x, start_y, dest_x, dest_y, status, created_at, started_at, ended_at, duration_sec, explored_pct, victims_detected, hazards_detected, distance_travelled)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    m.id,
    m.name,
    m.scenarioId,
    m.robotId,
    m.startX,
    m.startY,
    m.destX,
    m.destY,
    m.status,
    m.createdAt,
    m.startedAt,
    m.endedAt,
    m.durationSec,
    m.exploredPct,
    m.victimsDetected,
    m.hazardsDetected,
    m.distanceTravelled,
  );
}

export function listMissions(): MissionRecord[] {
  const rows = db.prepare(`SELECT * FROM missions ORDER BY created_at DESC LIMIT 100`).all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    scenarioId: r.scenario_id as MissionRecord['scenarioId'],
    robotId: String(r.robot_id),
    startX: Number(r.start_x),
    startY: Number(r.start_y),
    destX: Number(r.dest_x),
    destY: Number(r.dest_y),
    status: r.status as MissionRecord['status'],
    createdAt: String(r.created_at),
    startedAt: r.started_at ? String(r.started_at) : null,
    endedAt: r.ended_at ? String(r.ended_at) : null,
    durationSec: Number(r.duration_sec),
    exploredPct: Number(r.explored_pct),
    victimsDetected: Number(r.victims_detected),
    hazardsDetected: Number(r.hazards_detected),
    distanceTravelled: Number(r.distance_travelled),
  }));
}

export function saveVictim(v: VictimRecord): void {
  db.prepare(`
    INSERT OR REPLACE INTO victim_detections
    (id, mission_id, scenario_id, x, y, detected, detected_at, confidence, status, notes, signal_source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    v.id,
    v.missionId,
    v.scenarioId,
    v.x,
    v.y,
    v.detected ? 1 : 0,
    v.detectedAt,
    v.confidence,
    v.status,
    v.notes,
    v.signalSource,
  );
}

export function saveHazard(h: HazardRecord): void {
  db.prepare(`
    INSERT OR REPLACE INTO hazard_detections
    (id, mission_id, scenario_id, x, y, category, severity, detected, detected_at, status, precaution, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    h.id,
    h.missionId,
    h.scenarioId,
    h.x,
    h.y,
    h.category,
    h.severity,
    h.detected ? 1 : 0,
    h.detectedAt,
    h.status,
    h.precaution,
    h.notes,
  );
}

export function insertSensorReading(missionId: string, s: SensorSnapshot): void {
  db.prepare(`
    INSERT INTO sensor_readings
    (mission_id, timestamp, distance_front, distance_left, distance_right, distance_back, temperature_c, gas_ppm, air_quality_index, humidity_pct, env_condition, battery_pct, camera_status, visible_cells)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    missionId,
    s.timestamp,
    s.distanceFront,
    s.distanceLeft,
    s.distanceRight,
    s.distanceBack,
    s.temperatureC,
    s.gasPpm,
    s.airQualityIndex,
    s.humidityPct,
    s.envCondition,
    s.batteryPct,
    s.cameraStatus,
    s.visibleCells,
  );
}

export function insertAlert(a: AlertRecord): void {
  db.prepare(`
    INSERT OR REPLACE INTO alerts
    (id, mission_id, timestamp, category, location, description, severity, read)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    a.id,
    a.missionId,
    a.timestamp,
    a.category,
    a.location,
    a.description,
    a.severity,
    a.read ? 1 : 0,
  );
}

export function markAlertReadInDb(id: string): void {
  db.prepare(`UPDATE alerts SET read = 1 WHERE id = ?`).run(id);
}

export function clearReadAlertsInDb(missionId: string): void {
  db.prepare(`DELETE FROM alerts WHERE mission_id = ? AND read = 1`).run(missionId);
}

export function insertMissionLog(l: ExplainableDecisionLog): void {
  db.prepare(`
    INSERT OR REPLACE INTO mission_logs
    (id, mission_id, timestamp, layer, observation, condition, decision, reason, robot_x, robot_y)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    l.id,
    l.missionId,
    l.timestamp,
    l.layer,
    l.observation,
    l.condition,
    l.decision,
    l.reason,
    l.robotX,
    l.robotY,
  );
}

export function savePerformanceRecord(p: PerformanceSummary): void {
  db.prepare(`
    INSERT OR REPLACE INTO performance_records
    (mission_id, total_exploration_time_sec, path_length_steps, obstacles_encountered, explored_cells_count, total_passable_cells, victims_detected_count, hazards_detected_count, alternative_paths_selected, average_battery_drain, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    p.missionId,
    p.totalExplorationTimeSec,
    p.pathLengthSteps,
    p.obstaclesEncountered,
    p.exploredCellsCount,
    p.totalPassableCells,
    p.victimsDetectedCount,
    p.hazardsDetectedCount,
    p.alternativePathsSelected,
    p.averageBatteryDrain,
    new Date().toISOString(),
  );
}

export function getMissionDetailsFromDb(missionId: string): {
  logs: ExplainableDecisionLog[];
  victims: VictimRecord[];
  hazards: HazardRecord[];
  alerts: AlertRecord[];
  performance: PerformanceSummary | null;
  sensors: SensorSnapshot[];
} {
  const logs = (db
    .prepare(`SELECT * FROM mission_logs WHERE mission_id = ? ORDER BY timestamp DESC LIMIT 120`)
    .all(missionId) as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    missionId: String(r.mission_id),
    timestamp: String(r.timestamp),
    layer: r.layer as ExplainableDecisionLog['layer'],
    observation: String(r.observation),
    condition: String(r.condition),
    decision: String(r.decision),
    reason: String(r.reason),
    robotX: Number(r.robot_x),
    robotY: Number(r.robot_y),
  }));

  const victims = (db
    .prepare(`SELECT * FROM victim_detections WHERE mission_id = ?`)
    .all(missionId) as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    missionId: String(r.mission_id),
    scenarioId: r.scenario_id as VictimRecord['scenarioId'],
    x: Number(r.x),
    y: Number(r.y),
    detected: Boolean(r.detected),
    detectedAt: r.detected_at ? String(r.detected_at) : null,
    confidence: Number(r.confidence),
    status: r.status as VictimRecord['status'],
    notes: String(r.notes),
    simulated: true as const,
    signalSource: String(r.signal_source),
  }));

  const hazards = (db
    .prepare(`SELECT * FROM hazard_detections WHERE mission_id = ?`)
    .all(missionId) as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    missionId: String(r.mission_id),
    scenarioId: r.scenario_id as HazardRecord['scenarioId'],
    x: Number(r.x),
    y: Number(r.y),
    category: r.category as HazardRecord['category'],
    severity: r.severity as HazardRecord['severity'],
    detected: Boolean(r.detected),
    detectedAt: r.detected_at ? String(r.detected_at) : null,
    status: r.status as HazardRecord['status'],
    precaution: String(r.precaution),
    notes: String(r.notes),
    simulated: true as const,
  }));

  const alerts = (db
    .prepare(`SELECT * FROM alerts WHERE mission_id = ? ORDER BY timestamp DESC LIMIT 100`)
    .all(missionId) as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id),
    missionId: String(r.mission_id),
    timestamp: String(r.timestamp),
    category: r.category as AlertRecord['category'],
    location: String(r.location),
    description: String(r.description),
    severity: r.severity as AlertRecord['severity'],
    read: Boolean(r.read),
  }));

  const perfRow = db
    .prepare(`SELECT * FROM performance_records WHERE mission_id = ?`)
    .get(missionId) as Record<string, unknown> | undefined;

  const performance: PerformanceSummary | null = perfRow
    ? {
        missionId: String(perfRow.mission_id),
        totalExplorationTimeSec: Number(perfRow.total_exploration_time_sec),
        pathLengthSteps: Number(perfRow.path_length_steps),
        obstaclesEncountered: Number(perfRow.obstacles_encountered),
        exploredCellsCount: Number(perfRow.explored_cells_count),
        totalPassableCells: Number(perfRow.total_passable_cells),
        victimsDetectedCount: Number(perfRow.victims_detected_count),
        hazardsDetectedCount: Number(perfRow.hazards_detected_count),
        alternativePathsSelected: Number(perfRow.alternative_paths_selected),
        averageBatteryDrain: Number(perfRow.average_battery_drain),
      }
    : null;

  const sensors = (db
    .prepare(`SELECT * FROM sensor_readings WHERE mission_id = ? ORDER BY id DESC LIMIT 60`)
    .all(missionId) as Array<Record<string, unknown>>)
    .reverse()
    .map((r) => ({
      timestamp: String(r.timestamp),
      simulated: true as const,
      distanceFront: Number(r.distance_front),
      distanceLeft: Number(r.distance_left),
      distanceRight: Number(r.distance_right),
      distanceBack: Number(r.distance_back),
      temperatureC: Number(r.temperature_c),
      gasPpm: Number(r.gas_ppm),
      airQualityIndex: Number(r.air_quality_index),
      humidityPct: Number(r.humidity_pct),
      envCondition: r.env_condition as SensorSnapshot['envCondition'],
      batteryPct: Number(r.battery_pct),
      cameraStatus: r.camera_status as SensorSnapshot['cameraStatus'],
      visibleCells: Number(r.visible_cells),
    }));

  return { logs, victims, hazards, alerts, performance, sensors };
}

export function loadSettings(): SimulationSettings | null {
  const row = db.prepare(`SELECT value FROM app_settings WHERE key = 'simulation_settings'`).get() as
    | { value: string }
    | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.value) as SimulationSettings;
  } catch {
    return null;
  }
}

export function persistSettings(settings: SimulationSettings): void {
  db.prepare(`INSERT OR REPLACE INTO app_settings (key, value) VALUES ('simulation_settings', ?)`).run(
    JSON.stringify(settings),
  );
}

export function resetAllDatabaseRecords(): void {
  db.exec(`
    DELETE FROM sensor_readings;
    DELETE FROM alerts;
    DELETE FROM mission_logs;
    DELETE FROM victim_detections;
    DELETE FROM hazard_detections;
    DELETE FROM performance_records;
    DELETE FROM missions;
  `);
}
