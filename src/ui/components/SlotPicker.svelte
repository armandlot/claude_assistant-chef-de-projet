<script lang="ts">
  import { bestSlot, slotOptions } from '../../domain/scheduling';
  import { MAX_BLOCK } from '../../domain/rhythm';
  import { formatHHMM } from '../../domain/time';
  import type { Interval } from '../../domain/types';
  import { t } from '../../i18n/i18n.svelte';
  import Sheet from './Sheet.svelte';

  let {
    title,
    hint,
    free,
    duration,
    dreaded = false,
    splittable = false,
    onpick,
    onclose,
  }: {
    title: string;
    hint?: string;
    free: Interval[];
    duration: number;
    /** The user feels bad about the task: recommend doing it early. */
    dreaded?: boolean;
    /** A long task can start with a single block when no gap is long enough. */
    splittable?: boolean;
    onpick: (slot: Interval) => void;
    onclose: () => void;
  } = $props();

  const whole = $derived(slotOptions(free, duration));
  /** Too long for any gap today: offer one 75 + 15 min block instead of nothing. */
  const oneBlock = $derived(splittable && whole.length === 0 && duration > MAX_BLOCK);
  const options = $derived(oneBlock ? slotOptions(free, MAX_BLOCK) : whole);
  const best = $derived(bestSlot(free, options, dreaded));
  const ordered = $derived(best ? [best, ...options.filter((o) => o !== best)] : options);
</script>

<Sheet {title} {onclose}>
  {#if hint}<p class="faint">{hint}</p>{/if}
  {#if options.length === 0}
    <p class="muted">{t('today.noSlot', { n: duration })}</p>
  {:else}
    {#if oneBlock}<p class="muted">{t('slot.oneBlock')}</p>{/if}
    <div class="slots">
      {#each ordered as slot (slot.start)}
        <button class="slot" onclick={() => onpick(slot)}>
          <strong>{formatHHMM(slot.start)}</strong>
          <span>→ {formatHHMM(slot.end)}</span>
          {#if slot === best}<em>★ {t('slot.best')}</em>{/if}
        </button>
      {/each}
    </div>
    <p class="faint">{dreaded ? t('slot.whyDreaded') : t('slot.why')}</p>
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

  .slot em {
    font-style: normal;
    font-size: 0.78rem;
    font-weight: 600;
  }

  .slot strong {
    font-size: 1.1rem;
  }
</style>
