<script lang="ts">
  import { onMount } from 'svelte';
  import { bridgeScript } from '../../calendar/appsScript';
  import { t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';
  import { taskSync } from '../state/taskSync.svelte';
  import CopyPrompt from './CopyPrompt.svelte';
  import Sheet from './Sheet.svelte';

  let { onclose }: { onclose: () => void } = $props();

  let key = $state('');
  let busy = $state(false);
  let error = $state<string | null>(null);
  const linked = $derived(Boolean(app.settings.calendarLink?.url));

  onMount(async () => {
    key = await app.calendarLinkKey();
  });

  async function enable() {
    busy = true;
    error = await taskSync.enable();
    busy = false;
    if (!error) onclose();
  }
</script>

<Sheet title={t('gtasks.title')} {onclose}>
  <div class="setup">
    <p>{t('gtasks.intro')}</p>
    {#if !linked}
      <p class="error">{t('gtasks.needLink')}</p>
    {:else}
      <p class="faint">{t('gtasks.fields')}</p>

      <h3>{t('gtasks.step1')}</h3>
      <p class="faint">{t('gtasks.step1Body')}</p>
      {#if key}
        <CopyPrompt
          text={bridgeScript(key)}
          label={t('link.copy')}
          showLabel={t('link.show')}
          hideLabel={t('link.hide')}
        />
      {/if}
      <a
        class="btn"
        href="https://script.google.com/home"
        target="_blank"
        rel="noopener noreferrer"
      >
        {t('gtasks.open')} ↗
      </a>

      <h3>{t('gtasks.step2')}</h3>
      <p class="faint">{t('gtasks.step2Body')}</p>

      <h3>{t('gtasks.step3')}</h3>
      <p class="faint">{t('gtasks.step3Body')}</p>

      <h3>{t('gtasks.step4')}</h3>
      <p class="faint">{t('gtasks.step4Body')}</p>

      <h3>{t('gtasks.step5')}</h3>
      <p class="faint">{t('gtasks.step5Body')}</p>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <button type="button" class="btn primary block" onclick={enable} disabled={busy}>
        {busy ? t('link.connecting') : t('gtasks.enable')}
      </button>
      <p class="faint small">🔒 {t('gtasks.privacy')}</p>
    {/if}
  </div>
</Sheet>

<style>
  .setup {
    display: grid;
    gap: 0.5rem;
  }

  h3 {
    margin: 0.8rem 0 0;
    font-size: 1rem;
  }

  p {
    margin: 0;
  }

  .error {
    color: var(--danger, #b42318);
  }

  .small {
    font-size: 0.8rem;
  }

  a.btn {
    justify-self: start;
    text-decoration: none;
  }
</style>
