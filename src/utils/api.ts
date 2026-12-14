import { jsPDF } from 'jspdf';
import type { SimulationStatePayload } from '../types.ts';

export async function apiPost<T = SimulationStatePayload>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function apiGet<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function formatDuration(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function exportMissionCsv(state: SimulationStatePayload): void {
  const rows: string[][] = [
    ['AgniX Mission Report (Simulated Environment)'],
    ['Mission ID', state.activeMission.id],
    ['Mission Name', state.activeMission.name],
    ['Scenario', state.scenario.name],
    ['Status', state.activeMission.status],
    ['Robot Unit', state.robot.name],
    ['Duration (sec)', String(state.activeMission.durationSec)],
    ['Area Explored (%)', String(state.activeMission.exploredPct)],
    ['Distance Travelled (m)', String(state.robot.distanceTravelled)],
    ['Battery Remaining (%)', String(state.robot.battery.toFixed(1))],
    ['Obstacles Encountered', String(state.performance.obstaclesEncountered)],
    ['Alternative Paths Selected', String(state.performance.alternativePathsSelected)],
    [],
    ['SIMULATED VICTIM DETECTIONS'],
    ['ID', 'Coordinates', 'Detected', 'Confidence (%)', 'Status', 'Signal Source', 'Notes'],
    ...state.victims.map((v) => [
      v.id,
      `(${v.x},${v.y})`,
      v.detected ? 'Yes' : 'No',
      String(v.confidence),
      v.status,
      v.signalSource,
      v.notes.replace(/,/g, ';'),
    ]),
    [],
    ['SIMULATED HAZARD DETECTIONS'],
    ['ID', 'Category', 'Severity', 'Coordinates', 'Detected', 'Status', 'Precaution'],
    ...state.hazards.map((h) => [
      h.id,
      h.category,
      h.severity,
      `(${h.x},${h.y})`,
      h.detected ? 'Yes' : 'No',
      h.status,
      h.precaution.replace(/,/g, ';'),
    ]),
  ];

  const csvContent = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `agnix-mission-${state.activeMission.id}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportMissionPdf(state: SimulationStatePayload): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('AgniX — Autonomous Disaster Simulation Report', 14, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100);
  doc.text(
    `Software Simulation Record · Generated ${new Date().toLocaleString()} · Not Real-World Telemetry`,
    14,
    y,
  );
  doc.setTextColor(20);
  y += 8;

  doc.setDrawColor(180);
  doc.line(14, y, 196, y);
  y += 7;

  const summaryPairs: Array<[string, string]> = [
    ['Mission ID', state.activeMission.id],
    ['Mission Name', state.activeMission.name],
    ['Scenario', state.scenario.name],
    ['Mission Status', state.activeMission.status],
    ['Robot Unit', `${state.robot.name} (${state.robot.mode})`],
    ['Duration', formatDuration(state.activeMission.durationSec)],
    ['Area Explored', `${state.activeMission.exploredPct}% (${state.performance.exploredCellsCount}/${state.performance.totalPassableCells} cells)`],
    ['Distance Travelled', `${state.robot.distanceTravelled.toFixed(1)} m (${state.performance.pathLengthSteps} steps)`],
    ['Battery Remaining', `${state.robot.battery.toFixed(1)}%`],
    ['Obstacles / Reroutes', `${state.performance.obstaclesEncountered} obstacles · ${state.performance.alternativePathsSelected} reroutes`],
  ];

  doc.setFontSize(10);
  for (const [label, val] of summaryPairs) {
    doc.setFont('helvetica', 'bold');
    doc.text(`${label}:`, 14, y);
    doc.setFont('helvetica', 'normal');
    doc.text(val, 62, y);
    y += 6;
  }

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Simulated Victim Detections', 14, y);
  y += 6;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const detectedVictims = state.victims.filter((v) => v.detected);
  if (detectedVictims.length === 0) {
    doc.text('No simulated victims detected in current mission yet.', 14, y);
    y += 6;
  } else {
    for (const v of detectedVictims) {
      if (y > 270) {
        doc.addPage();
        y = 16;
      }
      doc.text(
        `${v.id} · (${v.x}, ${v.y}) · Conf: ${v.confidence}% · Status: ${v.status} · ${v.signalSource}`,
        14,
        y,
      );
      y += 5;
    }
  }

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Simulated Hazard Monitoring', 14, y);
  y += 6;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const detectedHazards = state.hazards.filter((h) => h.detected);
  if (detectedHazards.length === 0) {
    doc.text('No simulated hazards flagged in current mission yet.', 14, y);
    y += 6;
  } else {
    for (const h of detectedHazards) {
      if (y > 270) {
        doc.addPage();
        y = 16;
      }
      doc.text(
        `${h.id} · ${h.category} (${h.severity}) at (${h.x}, ${h.y}) · Status: ${h.status}`,
        14,
        y,
      );
      y += 5;
    }
  }

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Pathfinding Benchmark (Current Grid)', 14, y);
  y += 6;
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  for (const p of state.pathComparison) {
    doc.text(
      `${p.algorithm}: Found=${p.found ? 'Yes' : 'No'} | Steps=${p.pathLength} | Nodes=${p.nodesExpanded} | Cost=${p.totalCost} | Time=${p.executionMs}ms`,
      14,
      y,
    );
    y += 5;
  }

  doc.save(`agnix-report-${state.activeMission.id}.pdf`);
}
