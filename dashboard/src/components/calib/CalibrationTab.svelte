<script>
  import RunPanel from './RunPanel.svelte';
  import MeasurePanel from './MeasurePanel.svelte';
  import RunsTable from './RunsTable.svelte';
  import FitPanel from './FitPanel.svelte';
  import TracesPlot from './TracesPlot.svelte';
  import EventLog from '../EventLog.svelte';
</script>

<main>
  <div class="col">
    <RunPanel />
    <MeasurePanel />
    <EventLog />
  </div>
  <div class="col">
    <RunsTable />
    <FitPanel />
    <TracesPlot />
  </div>
</main>

<style>
  main { display: grid; gap: 12px; padding: 12px; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); }
  .col { display: grid; gap: 12px; align-content: start; min-width: 0; }
  @media (max-width: 1100px) { main { grid-template-columns: minmax(0, 1fr); padding: 8px 16px; } }
</style>
