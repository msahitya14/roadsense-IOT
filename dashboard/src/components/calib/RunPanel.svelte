<script>
  import { app } from '../../lib/state.svelte.js';
  import { calib, activeRun, startRun, endRun, cancelRun } from '../../lib/calib.svelte.js';
  import { f } from '../../lib/fmt.js';

  let speed = $state('slow');
  let notes = $state('');
  const PRESETS = ['slow', 'medium', 'fast', '25%', '50%', '75%', '100%'];
  let r = $derived(calib.activeId ? activeRun() : null);
  let elapsed = $derived((app.tick, r ? (Date.now() - r.startedAt) / 1000 : 0));
  let stale = $derived((app.tick, r?.car.lastAt ? Date.now() - r.car.lastAt > 6000 : false));
</script>

<div class="card">
  <h2>1 · Drive a run</h2>
  <ol class="steps mut">
    <li>Put the car on the <b>start mark</b>, facing the course, and press <b>Start run</b>. Keep it still ~3 s.</li>
    <li>Drive at the chosen speed to the end point and <b>stop completely</b> (wait until it says parked).</li>
    <li>Press <b>End run</b>, then measure with the scale and enter it in step 2.</li>
  </ol>
  <div class="row">
    speed / throttle
    <input bind:value={speed} list="speeds" style="width:110px" disabled={!!r} />
    <datalist id="speeds">{#each PRESETS as p}<option>{p}</option>{/each}</datalist>
    {#each ['slow', 'medium', 'fast'] as p}
      <button class:primary={speed === p} disabled={!!r} onclick={() => (speed = p)}>{p}</button>
    {/each}
  </div>
  <div class="row">
    <input bind:value={notes} placeholder="notes (surface, battery, …)" style="flex:1" disabled={!!r} />
  </div>
  <div class="row">
    {#if !r}
      <button class="primary big" disabled={app.broker !== 'connected'} onclick={() => startRun(speed, notes)}>
        ▶ Start run {('run' + String(calib.n + 1).padStart(2, '0'))}</button>
      {#if app.broker !== 'connected'}<span class="bad">connect to the broker first</span>
      {:else if !app.carOnline}<span class="warnc">car not online yet</span>{/if}
    {:else}
      <button class="primary big" onclick={endRun}>■ End run {r.label}</button>
      <button class="danger" onclick={cancelRun}>cancel</button>
    {/if}
  </div>

  {#if r}
    <div class="live">
      <div class="state">
        <span class="pill {r.car.mv ? 'ok' : ''}">{r.car.mv ? 'DRIVING' : r.car.poses ? 'parked' : 'waiting for data'}</span>
        <span class="mut">{r.label} · {r.speed} · {f(elapsed, 0)} s</span>
        {#if stale}<span class="pill warn">no data for {f((Date.now() - r.car.lastAt) / 1000, 0)} s</span>{/if}
      </div>
      <div class="tiles">
        <div><b>{f(r.car.T, 1)}</b><span>driving time (s)</span></div>
        <div><b>{f(r.car.dist, 2)}</b><span>estimated dist (m)</span></div>
        <div><b>{f(r.car.maxSpd, 2)}</b><span>max est. speed</span></div>
        <div><b>{f(r.car.psi, 1)}</b><span>raw yaw (°)</span></div>
        <div><b>{f(r.car.T > 0 ? r.car.V / r.car.T : NaN, 3)}</b><span>mean vib (g)</span></div>
        <div><b>{r.car.poses}</b><span>poses</span></div>
      </div>
    </div>
  {/if}
</div>

<style>
  .steps { margin: 0 0 8px 18px; padding: 0; font-size: 13px; }
  .steps li { margin: 2px 0; }
  .big { padding: 8px 18px; font-size: 15px; }
  .live { margin-top: 10px; }
  .state { display: flex; gap: 8px; align-items: center; margin-bottom: 6px; }
  .tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .tiles div { background: var(--card2); border-radius: 8px; padding: 6px 8px; }
  .tiles b { display: block; font-size: 18px; font-variant-numeric: tabular-nums; }
  .tiles span { color: var(--mut); font-size: 11px; }
</style>
