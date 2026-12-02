<script>
  import { onMount } from 'svelte';
  import L from 'leaflet';
  import { app } from '../../lib/state.svelte.js';
  import { calib, selectedRun, persist, haversine } from '../../lib/calib.svelte.js';
  import { f } from '../../lib/fmt.js';

  let r = $derived(calib.selectedId ? selectedRun() : null);
  let el, map, startMk, endMk, line;
  let pick = $state(null);  // 'start' | 'end'
  let mapDist = $derived(r?.meas.startLL && r?.meas.endLL ? haversine(r.meas.startLL, r.meas.endLL) : null);

  onMount(() => {
    map = L.map(el).setView([app.origin.lat, app.origin.lon], 19);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      { maxZoom: 22, maxNativeZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    startMk = L.circleMarker([0, 0], { radius: 7, color: '#2ecc71', fillOpacity: 1 }).bindTooltip('start');
    endMk = L.circleMarker([0, 0], { radius: 7, color: '#ff5a5f', fillOpacity: 1 }).bindTooltip('end');
    line = L.polyline([], { color: '#4aa3ff', dashArray: '6 6' }).addTo(map);
    map.on('click', (e) => {
      if (!r || !pick) return;
      const ll = [+e.latlng.lat.toFixed(7), +e.latlng.lng.toFixed(7)];
      if (pick === 'start') r.meas.startLL = ll; else r.meas.endLL = ll;
      pick = pick === 'start' ? 'end' : null;  // after the start, go straight to picking the end
      persist();
    });
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(el);
    return () => { ro.disconnect(); map.remove(); };
  });

  $effect(() => {  // draw the selected run's map points
    if (!map) return;
    const s = r?.meas.startLL, e = r?.meas.endLL;
    s ? startMk.setLatLng(s).addTo(map) : startMk.remove();
    e ? endMk.setLatLng(e).addTo(map) : endMk.remove();
    line.setLatLngs(s && e ? [s, e] : []);
  });

  const num = (v) => (v === '' || v == null || Number.isNaN(+v) ? null : +v);
  function setField(k, v) { r.meas[k] = num(v); persist(); }
</script>

<div class="card">
  <h2>2 · Measure {#if r}<span class="pill">{r.label}</span>{/if}</h2>
  {#if !r}
    <p class="mut">Drive a run first, or select a run in the table.</p>
  {:else}
    <div class="grid">
      <label>Measured distance, start → end (m)
        <input type="number" step="0.01" min="0" value={r.meas.L ?? ''} placeholder="e.g. 5.25"
          onchange={(e) => setField('L', e.target.value)} class="main" /></label>
      <label>Sideways offset at the end (m, left +) <span class="mut">optional</span>
        <input type="number" step="0.01" value={r.meas.lat ?? ''} placeholder="0.00"
          onchange={(e) => setField('lat', e.target.value)} /></label>
      <label>Final heading vs start direction (°, left +) <span class="mut">optional, for turns</span>
        <input type="number" step="1" value={r.meas.hdg ?? ''} placeholder="0"
          onchange={(e) => setField('hdg', e.target.value)} /></label>
    </div>
    <div class="cmp">
      car estimated <b>{f(r.car.dist, 2)} m</b> in <b>{f(r.car.T, 1)} s</b> of driving
      {#if r.meas.L > 0}
        · error <b class={Math.abs(r.car.dist - r.meas.L) / r.meas.L > 0.1 ? 'bad' : 'good'}>
          {f(r.car.dist - r.meas.L, 2)} m ({f((100 * (r.car.dist - r.meas.L)) / r.meas.L, 1)} %)</b>
        · true speed <b>{f(r.meas.L / Math.max(r.car.T, 1e-3), 3)} m/s</b>
      {/if}
    </div>
    <div class="row">
      <span class="mut">or mark it on the map:</span>
      <button class:primary={pick === 'start'} onclick={() => (pick = 'start')}>Pick start</button>
      <button class:primary={pick === 'end'} onclick={() => (pick = 'end')}>Pick end</button>
      {#if mapDist != null}
        <span>map distance <b>{f(mapDist, 2)} m</b></span>
        <button onclick={() => { r.meas.L = +mapDist.toFixed(2); persist(); }}>use it</button>
      {/if}
    </div>
  {/if}
  <div class="map" bind:this={el} class:picking={pick}></div>
  <p class="mut hint">Map points are only accurate to ~1–3 m: use them for long runs (30 m+). For short runs trust the scale.</p>
</div>

<style>
  .grid { display: grid; gap: 8px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  @media (max-width: 900px) { .grid { grid-template-columns: minmax(0, 1fr); } }
  label { display: flex; flex-direction: column; gap: 4px; font-size: 12px; color: var(--mut); }
  label input { width: 100%; }
  input.main { font-size: 18px; border-color: var(--acc); }
  .cmp { margin: 10px 0 4px; }
  .map { height: 260px; border-radius: 8px; margin-top: 6px; }
  .picking { cursor: crosshair; outline: 2px dashed var(--acc); }
  .hint { font-size: 11px; margin: 4px 0 0; }
</style>
