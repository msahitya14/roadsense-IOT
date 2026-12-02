// Calibration runs: start point -> drive -> stop -> measure with a tape/scale -> fit speed and gyro models.
// Each run is tagged on the car with `label runNN` after a `reset`, so its poses carry the parameter-free
// integrals since the start: T = drv_s (driving time), V = vib_int (∫vib dt), psi = yaw_raw (unscaled yaw).
import { app, poseListeners, send, log } from './state.svelte.js';
import { download, stamp } from './csv.js';

const KEY = 'rs2_calib';
function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? { runs: [], n: 0 }; } catch { return { runs: [], n: 0 }; }
}
const saved = load();

export const calib = $state({
  runs: saved.runs,      // finished and active runs
  n: saved.n,            // run counter for labels
  activeId: null,        // run currently driving
  selectedId: saved.runs.at(-1)?.id ?? null,
});

export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ runs: $state.snapshot(calib.runs), n: calib.n }));
  } catch { /* storage full or private mode */ }
}

export const runById = (id) => calib.runs.find((r) => r.id === id);
export const activeRun = () => runById(calib.activeId);
export const selectedRun = () => runById(calib.selectedId);

// ---------------------------------------------------------------- live capture
poseListeners.add((m) => {
  const r = activeRun();
  if (!r || m.label !== r.label) return;
  const c = r.car;
  c.T = m.drv_s; c.V = m.vib_int; c.psi = m.yaw_raw; c.dist = m.dist_m;
  c.x = m.x_m; c.y = m.y_m; c.hdg = m.hdg_deg; c.mv = m.mv; c.poses++;
  c.maxSpd = Math.max(c.maxSpd, m.spd_mps || 0);
  c.lastAt = m._rx;
  const last = r.trace.at(-1);
  if (!last || Math.hypot(m.x_m - last[0], m.y_m - last[1]) > 0.05) r.trace.push([m.x_m, m.y_m]);
  if (r.trace.length > 600) r.trace = r.trace.filter((_, i) => i % 2 === 0);  // keep storage small
});

// ---------------------------------------------------------------- run lifecycle
export function startRun(speed, notes) {
  if (activeRun()) return log('a run is already active: end or cancel it first', 'err');
  if (app.broker !== 'connected') return log('not connected to the broker', 'err');
  calib.n += 1;
  const label = 'run' + String(calib.n).padStart(2, '0');
  const run = {
    id: Date.now(), label, speed: speed || '', notes: notes || '', include: true,
    startedAt: Date.now(), endedAt: null, status: 'driving',
    car: { T: 0, V: 0, psi: 0, dist: 0, x: 0, y: 0, hdg: 0, mv: 0, poses: 0, maxSpd: 0, lastAt: null },
    meas: { L: null, lat: null, hdg: null, startLL: null, endLL: null },
    trace: [[0, 0]],
    params: app.params ? { v0: app.params.v0, spdMode: app.params.spdMode, kVib: app.params.kVib,
      gyroScale: app.params.gyroScale } : null,
  };
  calib.runs.push(run);
  calib.activeId = run.id;
  calib.selectedId = run.id;
  send('reset');
  send('label ' + label);
  log(`${label} started: keep the car still ~3 s on the start mark, then drive to the end point and stop`, 'ok');
  persist();
}

export function endRun() {
  const r = activeRun();
  if (!r) return;
  send('label none');
  r.status = 'done';
  r.endedAt = Date.now();
  if (r.car.mv) log(`${r.label}: ended while the car still reported DRIVING - stop fully before ending`, 'warn');
  if (!r.car.poses) log(`${r.label}: no poses were received for this run (is the bridge running?)`, 'err');
  calib.activeId = null;
  log(`${r.label} ended: driving ${r.car.T.toFixed(1)} s, estimated ${r.car.dist.toFixed(2)} m. Now enter the measured distance.`, 'ok');
  persist();
}

export function cancelRun() {
  const r = activeRun();
  if (!r) return;
  send('label none');
  calib.runs = calib.runs.filter((x) => x.id !== r.id);
  calib.activeId = null;
  calib.selectedId = calib.runs.at(-1)?.id ?? null;
  persist();
}

export function deleteRun(id) {
  if (id === calib.activeId) return cancelRun();
  calib.runs = calib.runs.filter((x) => x.id !== id);
  if (calib.selectedId === id) calib.selectedId = calib.runs.at(-1)?.id ?? null;
  persist();
}

export function clearAll() {
  if (activeRun()) send('label none');
  calib.runs = []; calib.n = 0; calib.activeId = null; calib.selectedId = null;
  persist();
}

// ---------------------------------------------------------------- geometry helpers
export function haversine(a, b) {
  const R = 6371000, rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad, dLon = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// measured end point in the run's start frame: straight-line distance L, lateral offset y (left +)
export function measuredEnd(r) {
  const L = r.meas.L, y = r.meas.lat ?? 0;
  if (!(L > 0)) return null;
  return [Math.sqrt(Math.max(L * L - y * y, 0)), y];
}

// ---------------------------------------------------------------- fits
function solve(X, y) {  // least squares for 1 or 2 columns, with leave-one-out residuals from the hat matrix
  const n = y.length, k = X[0].length;
  const A = [...Array(k)].map((_, i) => [...Array(k)].map((_, j) => X.reduce((s, r) => s + r[i] * r[j], 0)));
  const b = [...Array(k)].map((_, i) => X.reduce((s, r, t) => s + r[i] * y[t], 0));
  let inv;
  if (k === 1) inv = [[1 / A[0][0]]];
  else {
    const det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
    if (Math.abs(det) < 1e-12) return null;
    inv = [[A[1][1] / det, -A[0][1] / det], [-A[1][0] / det, A[0][0] / det]];
  }
  const beta = inv.map((row) => row.reduce((s, v, j) => s + v * b[j], 0));
  const pred = X.map((r) => r.reduce((s, v, j) => s + v * beta[j], 0));
  const res = y.map((v, i) => v - pred[i]);
  const h = X.map((r) => r.reduce((s, vi, i) => s + vi * r.reduce((t, vj, j) => t + inv[i][j] * vj, 0), 0));
  const loo = res.map((e, i) => e / Math.max(1 - h[i], 1e-6));
  const rms = (a) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
  const pctRms = (a) => Math.sqrt(a.reduce((s, v, i) => s + (100 * v / y[i]) ** 2, 0) / a.length);
  return { beta, pred, res, loo, rmse: rms(res), looRmse: rms(loo), looPct: pctRms(loo), n };
}

export function fits(runs) {
  const use = runs.filter((r) => r.status === 'done' && r.include && r.meas.L > 0 && r.car.T > 0.5);
  const out = { n: use.length, runs: use };
  if (use.length >= 2) out.D1 = solve(use.map((r) => [r.car.T]), use.map((r) => r.meas.L));
  if (use.length >= 3) out.D2 = solve(use.map((r) => [r.car.T, r.car.V]), use.map((r) => r.meas.L));
  // pick by leave-one-out error; D2 must beat D1 clearly (it has one more parameter)
  if (out.D2 && out.D1) out.best = out.D2.looRmse < 0.9 * out.D1.looRmse ? 'D2' : 'D1';
  else if (out.D1) out.best = 'D1';
  // gyro scale from runs with a measured end heading (needs turns: |psi| > 20 deg)
  const hd = use.filter((r) => r.meas.hdg != null && Math.abs(r.car.psi) > 20);
  if (hd.length) {
    const unwrap = (truth, psi) => psi + ((((truth - psi) % 360) + 540) % 360) - 180;
    const num = hd.reduce((s, r) => s + r.car.psi * unwrap(r.meas.hdg, r.car.psi), 0);
    const den = hd.reduce((s, r) => s + r.car.psi ** 2, 0);
    out.gyroScale = { s: num / den, n: hd.length };
  }
  // straight runs: heading drift = raw yaw per second of driving (should be ~0)
  const straight = use.filter((r) => Math.abs(r.car.psi) < 20);
  if (straight.length)
    out.drift = straight.reduce((s, r) => s + r.car.psi / Math.max(r.car.T, 1), 0) / straight.length;
  return out;
}

export function apply(f, which) {
  if (which === 'D1' && f.D1) {
    send('set spdMode 0'); send('set v0 ' + f.D1.beta[0].toFixed(4));
  } else if (which === 'D2' && f.D2) {
    send('set spdMode 2'); send('set v0 ' + f.D2.beta[0].toFixed(4)); send('set kVib ' + f.D2.beta[1].toFixed(4));
  }
  if (f.gyroScale) send('set gyroScale ' + f.gyroScale.s.toFixed(4));
  send('show');
}

// ---------------------------------------------------------------- export
export function exportRunsCsv() {
  // columns read by tools/fit_calibration.py (+ extra info columns it ignores)
  const head = ['run', 'end_x_m', 'end_y_m', 'end_lat', 'end_lon', 'path_len_m', 'end_hdg_deg', 'notes', 'speed',
    'include', 'drv_s', 'vib_int', 'yaw_raw', 'est_dist_m', 'start_lat', 'start_lon', 'started_iso'];
  const q = (v) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const lines = [head.join(',')];
  for (const r of calib.runs.filter((x) => x.status === 'done')) {
    const e = r.meas.lat != null ? measuredEnd(r) : null;
    lines.push([r.label, e ? e[0].toFixed(3) : '', e ? e[1].toFixed(3) : '', r.meas.endLL?.[0] ?? '', r.meas.endLL?.[1] ?? '',
      r.meas.L ?? '', r.meas.hdg ?? '', r.notes, r.speed, r.include ? 1 : 0, r.car.T.toFixed(3), r.car.V.toFixed(5),
      r.car.psi.toFixed(2), r.car.dist.toFixed(3), r.meas.startLL?.[0] ?? '', r.meas.startLL?.[1] ?? '',
      new Date(r.startedAt).toISOString()].map(q).join(','));
  }
  download(`calib-runs-${stamp()}.csv`, lines.join('\n'));
}
