<script>
  import Header from './components/Header.svelte';
  import LiveTab from './components/LiveTab.svelte';
  import CalibrationTab from './components/calib/CalibrationTab.svelte';
  import { app, save } from './lib/state.svelte.js';
  const setTab = (t) => { app.tab = t; save('tab', t); };
</script>

<Header />
<nav>
  <button class:active={app.tab === 'live'} onclick={() => setTab('live')}>Live</button>
  <button class:active={app.tab === 'calib'} onclick={() => setTab('calib')}>Calibration</button>
</nav>
{#if app.tab === 'calib'}
  <CalibrationTab />
{:else}
  <LiveTab />
{/if}

<style>
  nav { display: flex; gap: 4px; padding: 8px 16px 0; border-bottom: 1px solid var(--line); }
  nav button { border-radius: 8px 8px 0 0; border-bottom: none; background: transparent; color: var(--mut); padding: 6px 16px; }
  nav button.active { background: var(--card); color: var(--fg); border-color: var(--line); font-weight: 600; }
</style>
