import type {
  CellType,
  GridCell,
  HazardRecord,
  ScenarioDefinition,
  ScenarioId,
  VictimRecord,
} from '../src/types.ts';

export const GRID_WIDTH = 24;
export const GRID_HEIGHT = 16;

export const SCENARIOS: Record<ScenarioId, ScenarioDefinition> = {
  earthquake: {
    id: 'earthquake',
    name: 'Earthquake — Sector 4 Collapse',
    subtitle: 'Structural Rubble & Gas Leak Simulation',
    description:
      'Simulated post-seismic urban block with collapsed masonry structures, rubble choke points, trapped simulated victim beacons, and ruptured utility lines.',
    ambientTempC: 27.4,
    ambientGasPpm: 42,
    ambientHumidityPct: 51,
    start: { x: 1, y: 1 },
    defaultDestination: { x: 21, y: 13 },
  },
  fire: {
    id: 'fire',
    name: 'Fire-Affected Building — Refinery Wing B',
    subtitle: 'High-Temperature Corridors & Smoke Simulation',
    description:
      'Simulated industrial wing experiencing thermal hotspots, toxic smoke pockets, heat-restricted corridors, and trapped personnel beacons.',
    ambientTempC: 44.8,
    ambientGasPpm: 118,
    ambientHumidityPct: 24,
    start: { x: 1, y: 14 },
    defaultDestination: { x: 22, y: 2 },
  },
  flood: {
    id: 'flood',
    name: 'Flood-Affected Area — Riverfront District',
    subtitle: 'Submerged Pathways & High-Ground Routing',
    description:
      'Simulated flash-flooded municipal grid featuring impassable deep-water cells, blocked culverts, elevated safe zones, and stranded victim markers.',
    ambientTempC: 21.6,
    ambientGasPpm: 19,
    ambientHumidityPct: 89,
    start: { x: 1, y: 8 },
    defaultDestination: { x: 22, y: 7 },
  },
};

export function isCellPassable(type: CellType): boolean {
  return (
    type !== 'wall' &&
    type !== 'building' &&
    type !== 'rubble' &&
    type !== 'restricted' &&
    type !== 'water'
  );
}

export function buildScenarioEnvironment(
  scenarioId: ScenarioId,
  missionId: string,
): {
  grid: GridCell[][];
  victims: VictimRecord[];
  hazards: HazardRecord[];
} {
  const def = SCENARIOS[scenarioId];
  const grid: GridCell[][] = [];

  for (let y = 0; y < GRID_HEIGHT; y++) {
    const row: GridCell[] = [];
    for (let x = 0; x < GRID_WIDTH; x++) {
      const isBorder = x === 0 || y === 0 || x === GRID_WIDTH - 1 || y === GRID_HEIGHT - 1;
      row.push({
        x,
        y,
        type: isBorder ? 'wall' : 'road',
        explored: false,
        elevation: 1,
        baseTemp: def.ambientTempC,
        baseGas: def.ambientGasPpm,
      });
    }
    grid.push(row);
  }

  const setRect = (x1: number, y1: number, x2: number, y2: number, type: CellType, label?: string) => {
    for (let y = Math.max(1, y1); y <= Math.min(GRID_HEIGHT - 2, y2); y++) {
      for (let x = Math.max(1, x1); x <= Math.min(GRID_WIDTH - 2, x2); x++) {
        grid[y][x].type = type;
        if (label) grid[y][x].label = label;
      }
    }
  };

  const setCells = (coords: Array<[number, number]>, type: CellType, label?: string) => {
    for (const [x, y] of coords) {
      if (x > 0 && x < GRID_WIDTH - 1 && y > 0 && y < GRID_HEIGHT - 1) {
        grid[y][x].type = type;
        if (label) grid[y][x].label = label;
      }
    }
  };

  const victims: VictimRecord[] = [];
  const hazards: HazardRecord[] = [];

  if (scenarioId === 'earthquake') {
    setRect(1, 1, 2, 2, 'safe_zone', 'Staging Pad');
    setRect(4, 2, 6, 4, 'building', 'Collapsed Apt A');
    setRect(9, 1, 11, 5, 'building', 'Civic Tower');
    setRect(15, 2, 18, 4, 'building', 'Clinic Annex');
    setRect(4, 9, 7, 12, 'building', 'Warehouse West');
    setRect(12, 8, 15, 11, 'building', 'Substation');
    setRect(18, 9, 20, 12, 'building', 'Parking Deck');

    // Rubble & structural collapse choke points
    setCells(
      [
        [7, 3], [8, 3], [8, 4], [7, 7], [8, 7], [9, 7], [10, 7],
        [14, 5], [14, 6], [17, 6], [17, 7], [16, 12], [17, 12], [11, 13],
      ],
      'rubble',
      'Concrete Rubble',
    );
    setCells([[19, 4], [19, 5], [10, 10], [10, 11]], 'restricted', 'Unstable Overhang');

    // Passable hazard zones (robot feels heat/gas proximity & avoids if high weight)
    setCells([[6, 6], [7, 6], [6, 7]], 'gas_zone', 'Ruptured Gas Main');
    setCells([[13, 4], [14, 4], [13, 3]], 'heat_zone', 'Transformer Spark');
    setCells([[15, 13], [16, 13]], 'gas_zone', 'Secondary Vapor Pocket');
    setRect(20, 13, 22, 14, 'safe_zone', 'Extraction Zone');

    const victimSpots: Array<{ x: number; y: number; conf: number; src: string }> = [
      { x: 5, y: 5, conf: 92.4, src: 'Simulated Acoustic + Thermal Signature' },
      { x: 12, y: 3, conf: 88.1, src: 'Simulated Motion + IR Beacon' },
      { x: 9, y: 12, conf: 95.2, src: 'Simulated Acoustic Ping' },
      { x: 19, y: 7, conf: 86.7, src: 'Simulated Optical Vest Classifier' },
    ];
    victimSpots.forEach((v, idx) => {
      victims.push({
        id: `VIC-${missionId.slice(-4)}-${idx + 1}`,
        missionId,
        scenarioId,
        x: v.x,
        y: v.y,
        detected: false,
        detectedAt: null,
        confidence: v.conf,
        status: 'Newly detected',
        notes: '',
        simulated: true,
        signalSource: v.src,
      });
    });

    const hazardSpots: Array<Omit<HazardRecord, 'id' | 'missionId' | 'scenarioId' | 'detected' | 'detectedAt' | 'status' | 'notes' | 'simulated'>> = [
      {
        x: 7,
        y: 6,
        category: 'Gas-risk zone',
        severity: 'High',
        precaution: 'Maintain 2m standoff; trigger ventilation alert.',
      },
      {
        x: 13,
        y: 4,
        category: 'High-temperature zone',
        severity: 'Medium',
        precaution: 'Monitor chassis thermal threshold; reroute if >60°C.',
      },
      {
        x: 8,
        y: 7,
        category: 'Structural blockage',
        severity: 'High',
        precaution: 'Path impassable for wheeled/tracked unit; compute detour.',
      },
      {
        x: 19,
        y: 4,
        category: 'Restricted area',
        severity: 'High',
        precaution: 'Overhead slab collapse risk; entry prohibited.',
      },
      {
        x: 15,
        y: 13,
        category: 'Gas-risk zone',
        severity: 'Medium',
        precaution: 'Elevated methane PPM simulated; proceed with caution.',
      },
    ];
    hazardSpots.forEach((h, idx) => {
      hazards.push({
        ...h,
        id: `HAZ-${missionId.slice(-4)}-${idx + 1}`,
        missionId,
        scenarioId,
        detected: false,
        detectedAt: null,
        status: 'Active',
        notes: '',
        simulated: true,
      });
    });
  } else if (scenarioId === 'fire') {
    setRect(1, 13, 2, 14, 'safe_zone', 'Command Staging');
    setRect(4, 2, 6, 6, 'building', 'Boiler Bay 1');
    setRect(10, 3, 13, 7, 'building', 'Reactor Core Wall');
    setRect(16, 2, 19, 5, 'building', 'Storage Tank B');
    setRect(5, 10, 8, 13, 'building', 'Control Room');
    setRect(13, 10, 16, 13, 'building', 'Pump House');

    setCells([[7, 5], [8, 5], [9, 5], [14, 7], [15, 7], [18, 9], [19, 9]], 'rubble', 'Fallen Steelwork');
    setCells([[11, 8], [12, 8], [17, 6], [17, 7]], 'restricted', 'Flashover Exclusion');

    // Fire & smoke hazard zones
    setCells([[8, 3], [9, 3], [8, 4], [14, 3], [14, 4], [15, 4]], 'heat_zone', 'Active Thermal Plume');
    setCells([[10, 11], [11, 11], [12, 11], [19, 6], [20, 6]], 'heat_zone', 'Radiant Heat Corridor');
    setCells([[6, 8], [7, 8], [15, 8], [16, 8], [20, 4]], 'gas_zone', 'Dense Toxic Smoke');
    setRect(21, 1, 22, 3, 'safe_zone', 'North Exit Airlock');

    const victimSpots = [
      { x: 4, y: 8, conf: 91.0, src: 'Simulated Thermal Contrast + Beacon' },
      { x: 9, y: 9, conf: 87.5, src: 'Simulated Acoustic Distress Signal' },
      { x: 15, y: 2, conf: 94.1, src: 'Simulated IR Silhouette' },
      { x: 20, y: 8, conf: 89.3, src: 'Simulated Radio Telemetry Ping' },
    ];
    victimSpots.forEach((v, idx) => {
      victims.push({
        id: `VIC-${missionId.slice(-4)}-${idx + 1}`,
        missionId,
        scenarioId,
        x: v.x,
        y: v.y,
        detected: false,
        detectedAt: null,
        confidence: v.conf,
        status: 'Newly detected',
        notes: '',
        simulated: true,
        signalSource: v.src,
      });
    });

    const hazardSpots: Array<Omit<HazardRecord, 'id' | 'missionId' | 'scenarioId' | 'detected' | 'detectedAt' | 'status' | 'notes' | 'simulated'>> = [
      {
        x: 8,
        y: 3,
        category: 'High-temperature zone',
        severity: 'High',
        precaution: 'Thermal peak >85°C simulated; avoid direct transit.',
      },
      {
        x: 15,
        y: 4,
        category: 'High-temperature zone',
        severity: 'High',
        precaution: 'Superheated pipe manifold nearby; reroute around sector.',
      },
      {
        x: 7,
        y: 8,
        category: 'Gas-risk zone',
        severity: 'Medium',
        precaution: 'CO/smoke concentration elevated; optical visibility reduced.',
      },
      {
        x: 11,
        y: 8,
        category: 'Restricted area',
        severity: 'High',
        precaution: 'Flashover containment zone locked out.',
      },
      {
        x: 11,
        y: 11,
        category: 'High-temperature zone',
        severity: 'Medium',
        precaution: 'Radiant heat corridor; minimize dwell time.',
      },
    ];
    hazardSpots.forEach((h, idx) => {
      hazards.push({
        ...h,
        id: `HAZ-${missionId.slice(-4)}-${idx + 1}`,
        missionId,
        scenarioId,
        detected: false,
        detectedAt: null,
        status: 'Active',
        notes: '',
        simulated: true,
      });
    });
  } else {
    // Flood scenario
    setRect(1, 7, 2, 9, 'safe_zone', 'High Ground Launch');
    setRect(5, 2, 7, 4, 'building', 'Civic Clinic');
    setRect(11, 2, 13, 4, 'building', 'Power Relay');
    setRect(17, 2, 19, 5, 'building', 'School Block');
    setRect(5, 11, 8, 13, 'building', 'Depot South');
    setRect(14, 11, 17, 13, 'building', 'Water Treatment');

    // Deep water channels (impassable)
    setCells(
      [
        [4, 6], [4, 7], [4, 8], [5, 7], [6, 7], [9, 4], [9, 5], [9, 6],
        [10, 6], [10, 7], [10, 8], [10, 9], [14, 5], [14, 6], [14, 7],
        [15, 7], [15, 8], [19, 8], [19, 9], [19, 10], [12, 12], [12, 13],
      ],
      'water',
      'Deep Floodwater',
    );
    setCells([[8, 9], [8, 10], [16, 4], [16, 5]], 'rubble', 'Washed Debris');
    setCells([[11, 9], [12, 9]], 'restricted', 'Downed Power Line');
    setCells([[13, 8], [13, 9]], 'gas_zone', 'Chemical Runoff Sheen');
    setRect(21, 6, 22, 8, 'safe_zone', 'Evacuation Pier');

    const victimSpots = [
      { x: 6, y: 5, conf: 90.8, src: 'Simulated Visual + Emergency Beacon' },
      { x: 11, y: 11, conf: 93.6, src: 'Simulated Acoustic Ping' },
      { x: 16, y: 3, conf: 88.9, src: 'Simulated Thermal Rooftop Relay' },
      { x: 18, y: 11, conf: 92.1, src: 'Simulated Optical Detection' },
    ];
    victimSpots.forEach((v, idx) => {
      victims.push({
        id: `VIC-${missionId.slice(-4)}-${idx + 1}`,
        missionId,
        scenarioId,
        x: v.x,
        y: v.y,
        detected: false,
        detectedAt: null,
        confidence: v.conf,
        status: 'Newly detected',
        notes: '',
        simulated: true,
        signalSource: v.src,
      });
    });

    const hazardSpots: Array<Omit<HazardRecord, 'id' | 'missionId' | 'scenarioId' | 'detected' | 'detectedAt' | 'status' | 'notes' | 'simulated'>> = [
      {
        x: 5,
        y: 7,
        category: 'Flood water risk',
        severity: 'High',
        precaution: 'Submersion depth exceeds chassis clearance; avoid cell.',
      },
      {
        x: 10,
        y: 7,
        category: 'Flood water risk',
        severity: 'High',
        precaution: 'Swift flood channel; select dry high-ground bypass.',
      },
      {
        x: 11,
        y: 9,
        category: 'Restricted area',
        severity: 'High',
        precaution: 'Energized utility hazard in standing water.',
      },
      {
        x: 13,
        y: 8,
        category: 'Gas-risk zone',
        severity: 'Medium',
        precaution: 'Volatile surface runoff detected; monitor gas sensor.',
      },
      {
        x: 8,
        y: 9,
        category: 'Structural blockage',
        severity: 'Low',
        precaution: 'Storm debris blocking lower lane; use north corridor.',
      },
    ];
    hazardSpots.forEach((h, idx) => {
      hazards.push({
        ...h,
        id: `HAZ-${missionId.slice(-4)}-${idx + 1}`,
        missionId,
        scenarioId,
        detected: false,
        detectedAt: null,
        status: 'Active',
        notes: '',
        simulated: true,
      });
    });
  }

  // Compute elevated temperature & gas values smoothly around hazard cells
  for (let y = 0; y < GRID_HEIGHT; y++) {
    for (let x = 0; x < GRID_WIDTH; x++) {
      const cell = grid[y][x];
      for (let hy = 0; hy < GRID_HEIGHT; hy++) {
        for (let hx = 0; hx < GRID_WIDTH; hx++) {
          const other = grid[hy][hx];
          const dist = Math.hypot(x - hx, y - hy);
          if (other.type === 'heat_zone' && dist <= 3.5) {
            cell.baseTemp = Math.max(cell.baseTemp, def.ambientTempC + Math.round((4 - dist) * 16));
          }
          if (other.type === 'gas_zone' && dist <= 3.5) {
            cell.baseGas = Math.max(cell.baseGas, def.ambientGasPpm + Math.round((4 - dist) * 65));
          }
        }
      }
    }
  }

  // Ensure start and default destination are always passable
  grid[def.start.y][def.start.x].type = 'safe_zone';
  grid[def.defaultDestination.y][def.defaultDestination.x].type = 'safe_zone';

  return { grid, victims, hazards };
}
