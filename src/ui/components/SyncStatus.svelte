<script lang="ts">
  import { getLanguage, t } from '../../i18n/i18n.svelte';
  import { taskSync } from '../state/taskSync.svelte';

  const time = $derived(
    taskSync.lastSync
      ? new Date(taskSync.lastSync).toLocaleString(getLanguage(), {
          dateStyle: 'short',
          timeStyle: 'short',
        })
      : null,
  );
</script>

{#if taskSync.enabled}
  <p class="faint" role="status">
    Google Tasks ·
    {#if taskSync.busy}
      {t('gtasks.syncing')}
    {:else}
      {time ? t('gtasks.last', { time }) : t('gtasks.never')} ·
      <button class="link" onclick={() => taskSync.sync()}>{t('gtasks.now')}</button>
    {/if}
  </p>
  {#if taskSync.error}<p class="error" role="alert">{taskSync.error}</p>{/if}
{/if}

<style>
  p {
    margin: 0 0 0.5rem;
    font-size: 0.85rem;
  }

  .link {
    border: 0;
    background: none;
    padding: 0.3rem 0;
    font: inherit;
    color: var(--brand-2);
    text-decoration: underline;
    cursor: pointer;
  }

  .error {
    color: var(--danger, #b42318);
  }
</style>
