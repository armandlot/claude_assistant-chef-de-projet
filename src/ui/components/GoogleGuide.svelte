<script lang="ts">
  import { googleCalendarAvailable } from '../../calendar/google';
  import { t } from '../../i18n/i18n.svelte';

  let { open = false }: { open?: boolean } = $props();

  const DOC_URL =
    'https://github.com/armandlot/claude_assistant-chef-de-projet/blob/main/docs/google-calendar.md';
  const configured = googleCalendarAvailable();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
</script>

<details class="guide" {open}>
  <summary>{t('guide.google.title')}</summary>
  <ol>
    <li>{t('guide.google.step1')}</li>
    <li>{t('guide.google.step2')}</li>
    <li>{t('guide.google.step3')}</li>
    <li>{t('guide.google.step4')}</li>
    <li>{t('guide.google.step5')}</li>
  </ol>
  <p class="faint">{t('guide.google.note')}</p>
  {#if !configured}
    <p class="label">{t('guide.google.ownerTitle')}</p>
    <ol>
      <li>{t('guide.google.owner1')}</li>
      <li>{t('guide.google.owner2')}</li>
      <li>{t('guide.google.owner3', { origin })}</li>
      <li>{t('guide.google.owner4')}</li>
    </ol>
  {/if}
  <a href={DOC_URL} target="_blank" rel="noopener noreferrer">{t('guide.google.more')} ↗</a>
</details>

<style>
  .guide {
    font-size: 0.88rem;
    text-align: left;
  }

  summary {
    cursor: pointer;
    font-weight: 600;
    color: var(--brand-2);
  }

  ol {
    margin: 0.5rem 0;
    padding-left: 1.3rem;
    display: grid;
    gap: 0.3rem;
  }

  p {
    margin: 0.4rem 0;
  }
</style>
