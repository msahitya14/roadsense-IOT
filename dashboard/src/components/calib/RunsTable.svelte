<script>
  import { calib, persist, deleteRun, clearAll, exportRunsCsv } from '../../lib/calib.svelte.js';
  import { f } from '../../lib/fmt.js';

  let done = $derived(calib.runs.filter((r) => r.status === 'done'));
  const err = (r) => (r.meas.L > 0 ? (100 * (r.car.dist - r.meas.L)) / r.meas.L : NaN);
  function setL(r, v) { r.meas.L = v === '' ? null : +v; persist(); }
  function confirmClear() { if (confirm('Delete all calibration runs from this browser?')) clearAll(); }
</script>

<div class="card">
  <h2>Runs <span class="mut">{done.length} done · {done.filter((r) => r.meas.L > 0).length} measured</span>
    <span style="flex:1"></span>
    <button onclick={exportRunsCsv} disabled={!done.length}>Export runs CSV</button>
    <button class="danger" onclick={confirmClear} disabled={!calib.runs.length}>clear all</button>
  </h2>
  <div class="scroll">
    <table class="t">
      <thead>
        <tr><th title="use in the fit">use</th><th>run</th><th>speed</th><th>driving s</th><th>est. m</th>
          <th>measured m</th><th>error</th><th>true m/s</th><th>mean vib g</th><th>raw yaw °</th><th></th></tr>
      </thead>
      <tbody>
        {#each [...calib.runs].reverse() as r (r.id)}
          <tr class:sel={r.id === calib.selectedId} class:active={r.status === 'driving'}
            onclick={() => (calib.selectedId = r.id)}>
            <td><input type="checkbox" bind:checked={r.include} onchange={persist} onclick={(e) => e.stopPropagation()} /></td>
            <td class="mono">{r.label}{#if r.status === 'driving'} <span class="pill ok">live</span>{/if}</td>
            <td>{r.speed}</td>
            <td>{f(r.car.T, 1)}</td>
            <td>{f(r.car.dist, 2)}</td>
            <td><input type="number" step="0.01" min="0" class="L" value={r.meas.L ?? ''} placeholder="enter"
              onclick={(e) => e.stopPropagation()} onchange={(e) => setL(r, e.target.value)} /></td>
            <td class={Math.abs(err(r)) > 10 ? 'bad' : Number.isNaN(err(r)) ? '' : 'good'}>{Number.isNaN(err(r)) ? '–' : f(err(r), 1) + '%'}</td>
            <td>{r.meas.L > 0 ? f(r.meas.L / Math.max(r.car.T, 1e-3), 3) : '–'}</td>
            <td>{f(r.car.T > 0 ? r.car.V / r.car.T : NaN, 3)}</td>
            <td>{f(r.car.psi, 1)}</td>
            <td><button class="x" title="delete run" onclick={(e) => { e.stopPropagation(); deleteRun(r.id); }}>✕</button></td>
          </tr>
        {:else}
          <tr><td colspan="11" class="mut">No runs yet.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="mut hint">Runs are saved in this browser. Click a row to measure or check it. The CSV includes the car's
    raw integrals and works with <span class="mono">tools/fit_calibration.py</span>.</p>
</div>

<style>
  .scroll { max-height: 360px; overflow: auto; }
  .t { width: 100%; border-collapse: collapse; font-size: 13px; }
  .t th { text-align: left; color: var(--mut); font-weight: 500; font-size: 11px; text-transform: uppercase; padding: 4px; position: sticky; top: 0; background: var(--card); }
  .t td { padding: 3px 4px; border-bottom: 1px solid #1d2a37; font-variant-numeric: tabular-nums; }
  .t tr { cursor: pointer; }
  .t tr.sel { background: #1b2b3b; }
  .t tr.active td { color: var(--ok); }
  input.L { width: 80px; }
  .x { padding: 0 6px; background: transparent; border: none; color: var(--mut); }
  .x:hover { color: var(--bad); }
  .hint { font-size: 11px; margin: 6px 0 0; }
</style>
