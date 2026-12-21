<script lang="ts">
  import type { Suggestion } from '../../ai/types';
  import { quadrantOf } from '../../domain/eisenhower';
  import { t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';

  type Fields = { title: string; typeId: string; important: boolean; urgent: boolean };

  let {
    mine,
    suggestion,
    providerLabel,
    simulated,
    onapply,
    ondismiss,
  }: {
    mine: Fields;
    suggestion: Suggestion;
    providerLabel: string;
    simulated: boolean;
    onapply: (patch: Partial<Fields>) => void;
    ondismiss: () => void;
  } = $props();

  const typeName = (id?: string) => app.taskTypes.find((x) => x.id === id)?.name ?? '—';
  const prio = (f: { important: boolean; urgent: boolean }) =>
    t(`quadrant.${quadrantOf(f.important, f.urgent)}`);

  const rows = $derived([
    {
      key: 'ai.field.title' as const,
      mine: mine.title,
      theirs: suggestion.title,
      patch: { title: suggestion.title },
    },
    {
      key: 'ai.field.type' as const,
      mine: typeName(mine.typeId),
      theirs: typeName(suggestion.typeId),
      patch: suggestion.typeId ? { typeId: suggestion.typeId } : {},
    },
    {
      key: 'ai.field.priority' as const,
      mine: prio(mine),
      theirs: prio(suggestion),
      patch: { important: suggestion.important, urgent: suggestion.urgent },
    },
  ]);

  function useAll() {
    onapply(Object.assign({}, ...rows.map((r) => r.patch)));
    ondismiss();
  }
</script>

<section class="compare" aria-live="polite">
  <div class="heads">
    <span></span>
    <span class="h">{t('ai.yours')}</span>
    <span class="h ai">
      {t('ai.suggestion', { provider: providerLabel })}
      {#if simulated}<em class="sim">{t('ai.simulated')}</em>{/if}
    </span>
  </div>
  {#each rows as row (row.key)}
    <div class="row">
      <span class="k">{t(row.key)}</span>
      <span class="v">{row.mine}</span>
      <span class="v ai">
        {row.theirs}
        {#if row.theirs !== row.mine && Object.keys(row.patch).length}
          <button type="button" class="btn small use" onclick={() => onapply(row.patch)}>
            {t('ai.useThis')}
          </button>
        {/if}
      </span>
    </div>
  {/each}
  {#if simulated}<p class="faint">{t('ai.simulatedNote')}</p>{/if}
  <div class="actions">
    <button type="button" class="btn small" onclick={ondismiss}>{t('ai.keepMine')}</button>
    <button type="button" class="btn small primary" onclick={useAll}>{t('ai.useAll')}</button>
  </div>
</section>

<style>
  .compare {
    display: grid;
    gap: 0.5rem;
    padding: 0.8rem;
    border-radius: 12px;
    background: #fff;
    border: 1.5px solid #d9cdf3;
  }

  .heads,
  .row {
    display: grid;
    grid-template-columns: 4.6rem 1fr 1fr;
    gap: 0.6rem;
    align-items: start;
  }

  .h {
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--ink-2);
  }

  .h.ai {
    color: #6d28d9;
  }

  .sim {
    font-style: normal;
    font-size: 0.7rem;
    background: #ede9fe;
    color: #5b21b6;
    padding: 0.05rem 0.4rem;
    border-radius: 6px;
    margin-left: 0.25rem;
  }

  .k {
    font-size: 0.78rem;
    color: var(--ink-3);
    padding-top: 0.15rem;
  }

  .v {
    font-size: 0.9rem;
    overflow-wrap: anywhere;
  }

  .v.ai {
    background: #f6f3fe;
    border-radius: 8px;
    padding: 0.2rem 0.4rem;
    display: grid;
    gap: 0.3rem;
  }

  .use {
    justify-self: start;
    min-height: 28px;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.4rem;
  }

  p {
    margin: 0;
  }
</style>
