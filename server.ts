import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { WebSocketServer } from 'ws';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import { AgniXSimulationEngine } from './server/simulation.ts';
import type {
  HazardCategory,
  HazardSeverity,
  RobotControlMode,
  ScenarioId,
  SimulationSpeed,
  VictimClassification,
} from './src/types.ts';

dotenv.config();

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '5mb' }));

const engine = new AgniXSimulationEngine();

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'AgniX Simulation Core' });
});

app.get('/api/state', (_req, res) => {
  res.json(engine.getState());
});

app.post('/api/simulation/control', (req, res) => {
  const { action, speed } = req.body as {
    action: 'start' | 'pause' | 'resume' | 'stop' | 'reset';
    speed?: SimulationSpeed;
  };
  if (!['start', 'pause', 'resume', 'stop', 'reset'].includes(action)) {
    res.status(400).json({ error: 'Invalid simulation control action.' });
    return;
  }
  engine.controlSimulation(action, speed);
  res.json(engine.getState());
});

app.post('/api/simulation/step-mode', (req, res) => {
  const { enabled } = req.body as { enabled: boolean };
  engine.setStepByStepMode(Boolean(enabled));
  res.json(engine.getState());
});

app.post('/api/simulation/step', (req, res) => {
  const { granularity } = req.body as { granularity?: 'phase' | 'move' };
  const result = engine.stepDecision(granularity === 'phase' ? 'phase' : 'move');
  res.json({ ...result, state: engine.getState() });
});

app.post('/api/simulation/scenario', (req, res) => {
  const { scenarioId } = req.body as { scenarioId: ScenarioId };
  if (!['earthquake', 'fire', 'flood'].includes(scenarioId)) {
    res.status(400).json({ error: 'Invalid scenarioId.' });
    return;
  }
  engine.switchScenario(scenarioId);
  res.json(engine.getState());
});

app.post('/api/robot/mode', (req, res) => {
  const { mode } = req.body as { mode: RobotControlMode };
  if (mode !== 'autonomous' && mode !== 'manual') {
    res.status(400).json({ error: 'Invalid mode.' });
    return;
  }
  engine.setRobotMode(mode);
  res.json(engine.getState());
});

app.post('/api/robot/move', (req, res) => {
  const { command } = req.body as {
    command: 'forward' | 'backward' | 'left' | 'right' | 'stop' | 'emergency_stop';
  };
  if (!['forward', 'backward', 'left', 'right', 'stop', 'emergency_stop'].includes(command)) {
    res.status(400).json({ error: 'Invalid movement command.' });
    return;
  }
  const result = engine.manualCommand(command);
  res.json({ ...result, state: engine.getState() });
});

app.post('/api/robot/destination', (req, res) => {
  const { x, y } = req.body as { x: number; y: number };
  const result = engine.setDestination({ x: Number(x), y: Number(y) });
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }
  res.json({ ok: true, state: engine.getState() });
});

app.post('/api/map/edit', (req, res) => {
  const { x, y, tool, hazardCategory, hazardSeverity } = req.body as {
    x: number;
    y: number;
    tool: 'obstacle' | 'victim' | 'hazard' | 'clear';
    hazardCategory?: HazardCategory;
    hazardSeverity?: HazardSeverity;
  };
  const result = engine.editMapCell(Number(x), Number(y), tool, hazardCategory, hazardSeverity);
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }
  res.json({ ok: true, state: engine.getState() });
});

app.post('/api/map/reset', (_req, res) => {
  engine.controlSimulation('reset');
  res.json(engine.getState());
});

app.post('/api/victims/:id', (req, res) => {
  const { status, notes } = req.body as { status?: VictimClassification; notes?: string };
  const updated = engine.updateVictim(req.params.id, status, notes);
  if (!updated) {
    res.status(404).json({ error: 'Victim record not found.' });
    return;
  }
  res.json({ victim: updated, state: engine.getState() });
});

app.post('/api/hazards/:id', (req, res) => {
  const { status, notes } = req.body as {
    status?: 'Active' | 'Monitoring' | 'Reviewed';
    notes?: string;
  };
  const updated = engine.updateHazard(req.params.id, status, notes);
  if (!updated) {
    res.status(404).json({ error: 'Hazard record not found.' });
    return;
  }
  res.json({ hazard: updated, state: engine.getState() });
});

app.post('/api/alerts/:id/read', (req, res) => {
  engine.markAlertRead(req.params.id);
  res.json(engine.getState());
});

app.post('/api/alerts/clear-read', (_req, res) => {
  engine.clearReadAlerts();
  res.json(engine.getState());
});

app.get('/api/missions', (_req, res) => {
  res.json({ missions: engine.getAllMissions() });
});

app.get('/api/missions/:id', (req, res) => {
  res.json(engine.getMissionDetails(req.params.id));
});

app.post('/api/missions', (req, res) => {
  const { name, scenarioId, startX, startY, destX, destY, autoStart } = req.body as {
    name: string;
    scenarioId: ScenarioId;
    startX: number;
    startY: number;
    destX: number;
    destY: number;
    autoStart?: boolean;
  };
  const mission = engine.createMission({
    name,
    scenarioId,
    startX: Number(startX),
    startY: Number(startY),
    destX: Number(destX),
    destY: Number(destY),
    autoStart: Boolean(autoStart),
  });
  res.json({ mission, state: engine.getState() });
});

app.post('/api/missions/:id/action', (req, res) => {
  const { action } = req.body as {
    action: 'start' | 'pause' | 'resume' | 'complete' | 'abort';
  };
  const result = engine.missionAction(req.params.id, action);
  if (!result.ok) {
    res.status(404).json({ error: 'Active mission not matched.' });
    return;
  }
  res.json(engine.getState());
});

app.post('/api/ai/compare', (req, res) => {
  const { start, goal } = req.body as {
    start?: { x: number; y: number };
    goal?: { x: number; y: number };
  };
  const metrics = engine.compareAlgorithms(start, goal);
  res.json({ metrics, state: engine.getState() });
});

app.post('/api/cv-detect', async (req, res) => {
  const { imagePath, label } = req.body as { imagePath: string; label: string };
  const apiKey = process.env.GEMINI_API_KEY;

  // Deterministic simulated fallback boxes for test frames so demo always works cleanly
  const simulatedDefaults: Record<
    string,
    {
      summary: string;
      detections: Array<{ label: string; confidence: number; box: [number, number, number, number] }>;
    }
  > = {
    earthquake: {
      summary:
        'Simulated test image analysis: High-visibility sleeve fabric and gloved hand detected beneath concrete slab; structural debris occludes torso.',
      detections: [
        { label: 'Simulated Person Indicator (Arm/Vest)', confidence: 91.4, box: [32, 44, 65, 66] },
        { label: 'Concrete Slab Obstruction', confidence: 96.2, box: [44, 18, 92, 58] },
      ],
    },
    fire: {
      summary:
        'Simulated test image analysis: Smoke haze and high-temperature manifold corridor identified; zero unobstructed human silhouettes visible.',
      detections: [
        { label: 'Thermal Corridor Haze', confidence: 88.7, box: [28, 22, 68, 72] },
        { label: 'Steel Pipe Obstruction', confidence: 94.0, box: [14, 10, 34, 88] },
      ],
    },
    flood: {
      summary:
        'Simulated test image analysis: Pedestrian silhouette detected on elevated dry sidewalk left of concrete barrier; roadway submerged.',
      detections: [
        { label: 'Simulated Person on Sidewalk', confidence: 87.9, box: [10, 24, 17, 46] },
        { label: 'Submerged Flood Channel', confidence: 95.5, box: [28, 46, 98, 96] },
      ],
    },
  };

  const key = imagePath.includes('fire')
    ? 'fire'
    : imagePath.includes('flood')
      ? 'flood'
      : 'earthquake';

  if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
    try {
      const cleanRel = imagePath.replace(/^\//, '');
      const fullImgPath = path.resolve(process.cwd(), cleanRel);
      if (fs.existsSync(fullImgPath)) {
        const bytes = fs.readFileSync(fullImgPath).toString('base64');
        const ai = new GoogleGenAI({ apiKey });
        const resp = await ai.models.generateContent({
          model: 'gemini-2.5-flash',
          contents: [
            {
              inlineData: {
                mimeType: 'image/jpeg',
                data: bytes,
              },
            },
            {
              text: `You are running a software-only disaster robotics vision test on a test frame (${label}). Return strictly JSON with fields: "summary" (1 concise sentence noting this is a test-frame analysis) and "detections" (array of max 3 items with "label", "confidence" 0-100 number, and "box" [xmin, ymin, xmax, ymax] in 0-100 percentage coordinates).`,
            },
          ],
          config: {
            responseMimeType: 'application/json',
          },
        });
        const parsed = JSON.parse(resp.text || '{}');
        if (parsed.summary && Array.isArray(parsed.detections)) {
          res.json({
            engine: 'Pretrained Vision Model (Test Image Mode)',
            disclaimer: 'Test-image demonstration only — does not verify real-world rescue.',
            ...parsed,
          });
          return;
        }
      }
    } catch {
      // Fallback cleanly to deterministic simulated vision output
    }
  }

  res.json({
    engine: 'Simulated Vision Classifier (Test Image Mode)',
    disclaimer: 'Test-image demonstration only — does not verify real-world rescue.',
    ...simulatedDefaults[key],
  });
});

app.post('/api/settings', (req, res) => {
  const updated = engine.updateSettings(req.body);
  res.json({ settings: updated, state: engine.getState() });
});

app.post('/api/database/reset', (_req, res) => {
  engine.resetDatabase();
  res.json(engine.getState());
});

async function bootstrap() {
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'state', payload: engine.getState() }));
  });

  engine.subscribe((state) => {
    const msg = JSON.stringify({ type: 'state', payload: state });
    for (const client of wss.clients) {
      if (client.readyState === 1) {
        client.send(msg);
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AgniX Command Server running on http://0.0.0.0:${PORT}`);
  });
}

bootstrap();
