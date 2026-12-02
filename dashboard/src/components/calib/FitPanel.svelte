<script>
  import { app } from '../../lib/state.svelte.js';
  import { calib, fits, apply } from '../../lib/calib.svelte.js';
  import { f } from '../../lib/fmt.js';

  let F = $derived(fits(calib.runs));
  let cvSpeed, cvPred;

  // scatter: true speed (L/T) vs mean vibration (V/T), with both models' speed lines
  function drawSpeed() {
    if (!cvSpeed) return;
    const pts = F.runs.map((r) => ({ x: r.car.V / r.car.T, y: r.meas.L / r.car.T, s: r.speed }));
    plot(cvSpeed, pts, 'mean vibration (g)', 'true speed (m/s)', (xmin, xmax) => {
      const lines = [];
      if (F.D1) lines.push({ c: '#f5a623', pts: [[xmin, F.D1.beta[0]], [xmax, F.D1.beta[0]]], name: 'D1 constant' });
      if (F.D2) lines.push({ c: '#2ecc71', pts: [[xmin, F.D2.beta[0] + F.D2.beta[1] * xmin], [xmax, F.D2.beta[0] + F.D2.beta[1] * xmax]], name: 'D2 vib-linear' });
      return lines;
    });
  }
  // predicted vs measured distance for the best model (leave-one-out predictions)
  function drawPred() {
    if (!cvPred || !F.best) return;
    const m = F[F.best];
    const pts = F.runs.map((r, i) => ({ x: r.meas.L, y: r.meas.L - m.loo[i], s: r.speed }));
    plot(cvPred, pts, 'measured distance (m)', 'predicted, run left out (m)', (lo, hi) =>
      [{ c: '#8ba0b3', pts: [[lo, lo], [hi, hi]], name: 'perfect' }], true);
  }

  const SPEED_COL = { slow: '#4aa3ff', medium: '#f5a623', fast: '#ff5a5f' };
  function plot(cv, pts, xl, yl, lineFn, square = false) {
    const ctx = cv.getContext('2d'), dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    const L = 60, B = 32, T = 8, R = 10;
    if (!pts.length) { ctx.fillStyle = '#8ba0b3'; ctx.fillText('measure at least 2 runs', L, H / 2); return; }
    let xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys, 0), y1 = Math.max(...ys);
    if (square) { x0 = y0 = Math.min(x0, y0, 0); x1 = y1 = Math.max(x1, y1); }
    const padx = (x1 - x0 || 1) * 0.1, pady = (y1 - y0 || 1) * 0.1;
    x0 -= padx; x1 += padx; y1 += pady; if (!square) y0 = Math.max(0, y0 - pady); else y0 -= pady;
    const X = (v) => L + ((v - x0) / (x1 - x0)) * (W - L - R), Y = (v) => H - B - ((v - y0) / (y1 - y0)) * (H - B - T);
    ctx.strokeStyle = '#2a3846'; ctx.fillStyle = '#8ba0b3'; ctx.font = '10px system-ui'; ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const gx = x0 + ((x1 - x0) * i) / 4, gy = y0 + ((y1 - y0) * i) / 4;
      ctx.beginPath(); ctx.moveTo(X(gx), T); ctx.lineTo(X(gx), H - B); ctx.moveTo(L, Y(gy)); ctx.lineTo(W - R, Y(gy)); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(gx.toFixed(gx < 1 ? 3 : 1), X(gx), H - B + 12);
      ctx.textAlign = 'right'; ctx.fillText(gy.toFixed(gy < 2 ? 2 : 1), L - 4, Y(gy) + 3);
    }
    ctx.textAlign = 'center'; ctx.fillText(xl, L + (W - L - R) / 2, H - 4);
    ctx.save(); ctx.translate(12, T + (H - B - T) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(yl, 0, 0); ctx.restore();
    ctx.textAlign = 'left';
    let ly = T + 12;
    for (const ln of lineFn(x0, x1)) {
      ctx.strokeStyle = ln.c; ctx.lineWidth = 2; ctx.setLineDash(ln.name === 'perfect' ? [4, 4] : []);
      ctx.beginPath(); ctx.moveTo(X(ln.pts[0][0]), Y(ln.pts[0][1])); ctx.lineTo(X(ln.pts[1][0]), Y(ln.pts[1][1])); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = ln.c; ctx.fillText('— ' + ln.name, L + 8, ly); ly += 13;
    }
    for (const p of pts) {
      ctx.fillStyle = SPEED_COL[p.s] || '#e6edf3';
      ctx.beginPath(); ctx.arc(X(p.x), Y(p.y), 4.5, 0, 7); ctx.fill();
    }
  }
  $effect(() => { F; app.tick; drawSpeed(); drawPred(); });
</script>

<div class="card">
  <h2>3 · Fit {#if F.n}<span class="mut">{F.n} measured run{F.n === 1 ? '' : 's'} used</span>{/if}</h2>
  {#if F.n < 2}
    <p class="mut">Measure at least 2 runs (3+ for the vibration model). Use several speeds: slow, medium, fast,
      2–4 runs each, with different lengths.</p>
  {:else}
    <table class="kv">
      <tbody>
        <tr class:best={F.best === 'D1'}>
          <td><b>D1</b> constant speed <span class="mono">L = v0·T</span></td>
          <td>v0 = <b>{f(F.D1.beta[0], 4)}</b> m/s</td>
          <td>error {f(F.D1.rmse, 2)} m · <b>left-out {f(F.D1.looRmse, 2)} m ({f(F.D1.looPct, 1)} %)</b></td>
          <td><button onclick={() => apply(F, 'D1')}>apply</button></td>
        </tr>
        {#if F.D2}
          <tr class:best={F.best === 'D2'}>
            <td><b>D2</b> speed from vibration <span class="mono">L = v0·T + kVib·∫vib</span></td>
            <td>v0 = <b>{f(F.D2.beta[0], 4)}</b> · kVib = <b>{f(F.D2.beta[1], 3)}</b></td>
            <td>error {f(F.D2.rmse, 2)} m · <b>left-out {f(F.D2.looRmse, 2)} m ({f(F.D2.looPct, 1)} %)</b></td>
            <td><button onclick={() => apply(F, 'D2')}>apply</button></td>
          </tr>
        {/if}
      </tbody>
    </table>
    <p class="verdict">
      Recommended: <b>{F.best === 'D2' ? 'D2 (speed from vibration)' : 'D1 (constant speed)'}</b> —
      {F.best === 'D2'
        ? 'vibration explains the speed differences between your runs clearly better than one constant speed.'
        : F.D2 ? 'the vibration model is not clearly better on runs it has not seen; keep it simple (and keep the throttle consistent).'
        : 'measure a third run to test the vibration model.'}
      "Left-out" error = each run predicted by a fit that never saw it: quote this as the expected accuracy.
    </p>
    {#if F.gyroScale}
      <p>Gyro scale from {F.gyroScale.n} turn run(s): <b>{f(F.gyroScale.s, 4)}</b> (applied together with the speed model)</p>
    {/if}
    {#if F.drift != null}
      <p class="mut">Straight runs: raw heading change {f(F.drift, 3)} °/s of driving on average
        {Math.abs(F.drift) > 0.5 ? '— high: check the mount is rigid and park 3 s before each run' : '— good'}.</p>
    {/if}
    {#if app.params}
      <p class="mut">Car now: spdMode {app.params.spdMode}, v0 {app.params.v0}, kVib {app.params.kVib}, gyroScale {app.params.gyroScale}</p>
    {/if}
  {/if}
  <div class="plots">
    <div><div class="mut t">Speed vs vibration (dot colour = speed tag)</div><canvas bind:this={cvSpeed}></canvas></div>
    <div><div class="mut t">Measured vs predicted distance ({F.best ?? '–'})</div><canvas bind:this={cvPred}></canvas></div>
  </div>
  <div class="legend mut"><span style="background:#4aa3ff"></span>slow <span style="background:#f5a623"></span>medium
    <span style="background:#ff5a5f"></span>fast <span style="background:#e6edf3"></span>other</div>
</div>

<style>
  tr.best td { background: #15301f; }
  .kv td:nth-child(n) { text-align: left; }
  .verdict { font-size: 13px; }
  .plots { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 8px; }
  @media (max-width: 900px) { .plots { grid-template-columns: 1fr; } }
  canvas { width: 100%; height: 230px; background: var(--card2); border-radius: 8px; display: block; }
  .t { font-size: 12px; margin-bottom: 2px; }
  .legend span { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin: 0 3px 0 8px; }
</style>
