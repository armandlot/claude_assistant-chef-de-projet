<script lang="ts">
  import { t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';
  import Sheet from './Sheet.svelte';

  let {
    intro = false,
    onclose,
    onenabled,
  }: { intro?: boolean; onclose: () => void; onenabled?: () => void } = $props();

  async function enable() {
    await app.updateSettings({ mic: 'on', micIntroSeen: true });
    onclose();
    onenabled?.();
  }

  async function hide() {
    await app.updateSettings({ mic: 'hidden', micIntroSeen: true });
    onclose();
  }

  async function dismiss() {
    await app.updateSettings({ micIntroSeen: true });
    onclose();
  }
</script>

<Sheet title={intro ? t('mic.intro.title') : t('mic.consent.title')} onclose={dismiss}>
  {#if intro}<p>{t('mic.intro.body')}</p>{/if}
  <p class="muted">{t('mic.consent.body')}</p>
  <div class="actions">
    <button type="button" class="btn primary block" onclick={enable}>
      🎙 {t('mic.consent.enable')}
    </button>
    <button type="button" class="btn block" onclick={dismiss}>
      {intro ? t('mic.intro.ok') : t('common.cancel')}
    </button>
    <button type="button" class="btn ghost block hide" onclick={hide}>
      {t('mic.consent.hide')}
    </button>
  </div>
</Sheet>

<style>
  p {
    margin: 0;
  }

  .actions {
    display: grid;
    gap: 0.5rem;
  }

  .hide {
    color: var(--ink-2);
    font-weight: 500;
  }
</style>
