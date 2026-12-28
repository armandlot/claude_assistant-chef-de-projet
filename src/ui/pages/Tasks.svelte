<script lang="ts">
  import { compareTasks } from '../../domain/sorting';
  import { t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';
  import SyncStatus from '../components/SyncStatus.svelte';
  import TaskRow from '../components/TaskRow.svelte';

  const open = $derived(app.tasks.filter((x) => !x.done).sort(compareTasks));
  const done = $derived(app.tasks.filter((x) => x.done).sort((a, b) => b.createdAt - a.createdAt));
</script>

<header class="head"><h1>{t('tasks.title')}</h1></header>
<SyncStatus />

{#if app.tasks.length === 0}
  <p class="muted">{t('tasks.empty')}</p>
{/if}

{#if open.length}
  <h2>{t('tasks.open')} · {open.length}</h2>
  <ul class="list">
    {#each open as task (task.id)}<TaskRow {task} />{/each}
  </ul>
{/if}

{#if done.length}
  <h2>{t('tasks.done')} · {done.length}</h2>
  <ul class="list">
    {#each done as task (task.id)}<TaskRow {task} />{/each}
  </ul>
{/if}

<style>
  .head {
    margin: 0.5rem 0 1rem;
  }

  h2 {
    margin: 1rem 0 0.6rem;
  }

  .list {
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }
</style>
