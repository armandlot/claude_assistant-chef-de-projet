<script lang="ts">
  import { onMount } from 'svelte';
  import { bridgeScript, parseCalendarLink } from '../../calendar/appsScript';
  import { t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';
  import Sheet from './Sheet.svelte';

  let { onclose }: { onclose: () => void } = $props();

  let key = $state('');
  let script = $derived(key ? bridgeScript(key) : '');
  let showScript = $state(false);
  let copied = $state(false);
  let pasted = $state(app.settings.calendarLink?.url ?? '');
  let busy = $state(false);
  let error = $state<string | null>(null);
  let area = $state<HTMLTextAreaElement | null>(null);

  onMount(async () => {
    key = await app.calendarLinkKey();
  });

  async function copyScript() {
    try {
      await navigator.clipboard.writeText(script);
    } catch {
      showScript = true;
      await Promise.resolve();
      area?.select();
      document.execCommand('copy');
    }
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }

  async function connect() {
    error = null;
    const link = parseCalendarLink(pasted, key);
    if (!link) {
      error = t('calendar.error.link_url');
      return;
    }
    busy = true;
    error = await app.connectCalendarLink(link);
    busy = false;
    if (!error) onclose();
  }
</script>

<Sheet title={t('link.title')} {onclose}>
  <div class="link-setup">
    <p>{t('link.intro')}</p>
    <p class="faint">💻 {t('link.computer')}</p>

    <h3>{t('link.step1')}</h3>
    <p class="faint">{t('link.step1Body')}</p>
    <div class="line">
      <button type="button" class="btn primary" onclick={copyScript} disabled={!key}>
        {copied ? `✓ ${t('link.copied')}` : `⧉ ${t('link.copy')}`}
      </button>
      <button type="button" class="btn ghost small" onclick={() => (showScript = !showScript)}>
        {showScript ? t('link.hide') : t('link.show')}
      </button>
    </div>
    {#if showScript}
      <textarea bind:this={area} readonly rows="10" value={script}></textarea>
    {/if}

    <h3>{t('link.step2')}</h3>
    <p class="faint">{t('link.step2Body')}</p>
    <a
      class="btn"
      href="https://script.google.com/create"
      target="_blank"
      rel="noopener noreferrer"
    >
      {t('link.open')} ↗
    </a>

    <h3>{t('link.step3')}</h3>
    <ol>
      <li>{t('link.step3a')}</li>
      <li>{t('link.step3b')}</li>
      <li>{t('link.step3c')}</li>
    </ol>

    <h3>{t('link.step4')}</h3>
    <p class="faint">{t('link.step4Body')}</p>
    <input
      type="url"
      inputmode="url"
      autocomplete="off"
      spellcheck="false"
      placeholder={t('link.placeholder')}
      bind:value={pasted}
    />
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button
      type="button"
      class="btn primary block"
      onclick={connect}
      disabled={busy || !pasted.trim() || !key}
    >
      {busy ? t('link.connecting') : t('link.connect')}
    </button>

    <p class="faint small">🔒 {t('link.privacy')}</p>
  </div>
</Sheet>

<style>
  .link-setup {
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

  .line {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }

  textarea,
  input {
    width: 100%;
    font: inherit;
    font-size: 0.85rem;
  }

  textarea {
    font-family: ui-monospace, monospace;
    font-size: 0.75rem;
  }

  ol {
    margin: 0;
    padding-left: 1.2rem;
    display: grid;
    gap: 0.3rem;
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
