<script>
  // Every run's estimated path from the common start (x forward = up, y left = left) with its measured end point.
  import { app } from '../../lib/state.svelte.js';
  import { calib, measuredEnd } from '../../lib/calib.svelte.js';

  let cv;
  const COLS = ['#4aa3ff', '#2ecc71', '#f5a623', '#ff5a5f', '#c38cff', '#3dd6d0', '#ffd166', '#ef476f'];

  function draw() {
    if (!cv) return;
    const ctx = cv.getContext('2d'), dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const runs = calib.runs;
    let minX = 0, maxX = 1, minY = -0.5, maxY = 0.5;
    for (const r of runs) {
      for (const [x, y] of r.trace) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
      const e = measuredEnd(r);
      if (e) { maxX = Math.max(maxX, e[0]); minY = Math.min(minY, e[1]); maxY = Math.max(maxY, e[1]); }
    }
    const span = Math.max(maxX - minX, maxY - minY) * 1.15, cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    const s = Math.min(W, H) / span;
    const T = (x, y) => [W / 2 - (y - cy) * s, H / 2 - (x - cx) * s];
    const step = span > 60 ? 10 : span > 20 ? 5 : span > 5 ? 1 : 0.5;
    ctx.strokeStyle = '#1c2834'; ctx.fillStyle = '#4b5d6e'; ctx.font = '10px system-ui'; ctx.lineWidth = 1;
    for (let g = Math.floor((cx - span) / step) * step; g <= cx + span; g += step) {
      const [, yy] = T(g, 0); ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke(); ctx.fillText(+g.toFixed(1) + ' m', 2, yy - 2);
    }
    for (let g = Math.floor((cy - span) / step) * step; g <= cy + span; g += step) {
      const [xx] = T(0, g); ctx.beginPath(); ctx.moveTo(xx, 0); ctx.lineTo(xx, H); ctx.stroke();
    }
    runs.forEach((r, i) => {
      const c = COLS[i % COLS.length], sel = r.id === calib.selectedId;
      ctx.globalAlpha = r.include ? 1 : 0.3;
      ctx.strokeStyle = c; ctx.lineWidth = sel ? 3.5 : 1.8;
      ctx.beginPath();
      r.trace.forEach(([x, y], k) => (k ? ctx.lineTo(...T(x, y)) : ctx.moveTo(...T(x, y))));
      ctx.stroke();
      const e = measuredEnd(r);
      if (e) {  // measured end: cross
        const [px, py] = T(e[0], e[1]); ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(px - 6, py - 6); ctx.lineTo(px + 6, py + 6); ctx.moveTo(px + 6, py - 6); ctx.lineTo(px - 6, py + 6); ctx.stroke();
      }
      const last = r.trace.at(-1);
      if (last) { ctx.fillStyle = c; ctx.fillText(r.label, ...T(last[0], last[1]).map((v, j) => v + (j ? -6 : 6))); }
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(...T(0, 0), 5, 0, 7); ctx.fill();
    ctx.fillStyle = '#8ba0b3'; ctx.fillText('start', ...T(0, 0).map((v, j) => v + (j ? 14 : -12)));
  }
  $effect(() => { app.tick; calib.selectedId; calib.runs.length; draw(); });
</script>

<div class="card">
  <h2>Run paths <span class="mut">car estimate (line) vs measured end (✕) · straight runs should end on the centre line</span></h2>
  <canvas bind:this={cv}></canvas>
</div>

<style>
  canvas { width: 100%; height: 420px; background: var(--card2); border-radius: 8px; display: block; }
</style>
