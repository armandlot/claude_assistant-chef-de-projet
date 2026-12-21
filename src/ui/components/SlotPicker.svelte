<script lang="ts">
  import { slotOptions } from '../../domain/scheduling';
  import { formatHHMM } from '../../domain/time';
  import type { Interval } from '../../domain/types';
  import { t } from '../../i18n/i18n.svelte';
  import Sheet from './Sheet.svelte';

  let {
    title,
    hint,
    free,
    duration,
    onpick,
    onclose,
  }: {
    title: string;
    hint?: string;
    free: Interval[];
    duration: number;
    onpick: (slot: Interval) => void;
    onclose: () => void;
  } = $props();

  const options = $derived(slotOptions(free, duration));
</script>

<Sheet {title} {onclose}>
  {#if hint}<p class="faint">{hint}</p>{/if}
  {#if options.length === 0}
    <p class="muted">{t('today.noSlot', { n: duration })}</p>
  {:else}
    <div class="slots">
      {#each options as slot (slot.start)}
        <button class="slot" onclick={() => onpick(slot)}>
          <strong>{formatHHMM(slot.start)}</strong>
          <span>→ {formatHHMM(slot.end)}</span>
        </button>
      {/each}
    </div>
  {/if}
</Sheet>

<style>
  .slots {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr));
    gap: 0.5rem;
  }

  .slot {
    display: grid;
    gap: 0.1rem;
    padding: 0.7rem;
    border-radius: 12px;
    border: 1.5px solid #b7d3bf;
    background: #f1f8f3;
    color: var(--ok);
    font-size: 0.9rem;
  }

  .slot strong {
    font-size: 1.1rem;
  }
</style>
