<script lang="ts">
  import { t } from '../../i18n/i18n.svelte';

  let {
    text,
    label = t('handoff.copy'),
    showLabel = t('handoff.show'),
    hideLabel = t('handoff.hide'),
  }: { text: string; label?: string; showLabel?: string; hideLabel?: string } = $props();

  let copied = $state(false);
  let open = $state(false);
  let area = $state<HTMLTextAreaElement | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older browsers or no clipboard permission: select the text and use the legacy command.
      open = true;
      await Promise.resolve();
      area?.select();
      document.execCommand('copy');
    }
    copied = true;
    setTimeout(() => (copied = false), 2000);
  }
</script>

<div class="copy">
  <div class="line">
    <button type="button" class="btn primary" onclick={copy}>
      {copied ? `✓ ${t('handoff.copied')}` : `⧉ ${label}`}
    </button>
    <button type="button" class="btn ghost small" onclick={() => (open = !open)}>
      {open ? hideLabel : showLabel}
    </button>
  </div>
  {#if open}
    <textarea class="input prompt" readonly bind:this={area} value={text}></textarea>
  {/if}
</div>

<style>
  .copy {
    display: grid;
    gap: 0.5rem;
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }

  .prompt {
    min-height: 12rem;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.78rem;
  }
</style>
