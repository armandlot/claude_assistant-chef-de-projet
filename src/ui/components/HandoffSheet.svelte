<script lang="ts">
  import {
    buildHandoffPrompt,
    HandoffParseError,
    parseHandoffAnswer,
    type HandoffItem,
    type HandoffResult,
  } from '../../ai/handoff';
  import { sampleHandoffAnswer } from '../../ai/handoffSample';
  import { quadrantOf } from '../../domain/eisenhower';
  import { protectedRangesForDay } from '../../domain/scheduling';
  import { topTasks } from '../../domain/top';
  import { formatHHMM } from '../../domain/time';
  import type { Interval, Task } from '../../domain/types';
  import { untrack } from 'svelte';
  import { t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';
  import CopyPrompt from './CopyPrompt.svelte';
  import Sheet from './Sheet.svelte';

  let { tasks, free, onclose }: { tasks: Task[]; free: Interval[]; onclose: () => void } = $props();

  // Snapshot the prompt once, so the answer is always read against the prompt that was copied.
  const prompt = untrack(() =>
    buildHandoffPrompt({
      day: app.today,
      language: app.settings.language,
      tasks: $state.snapshot(tasks) as Task[],
      types: $state.snapshot(app.taskTypes),
      defaultDurationMin: app.settings.defaultDurationMin,
      pickTop: true,
      schedule: app.calendarConnected
        ? {
            events: $state.snapshot(app.events),
            protectedRanges: protectedRangesForDay(app.settings.protectedRanges, app.today),
            free: $state.snapshot(free),
            bufferAfterMeetingMin: app.settings.bufferAfterMeetingMin,
            workStart: app.settings.workStart,
            workEnd: app.settings.workEnd,
          }
        : undefined,
    }),
  );

  let answer = $state('');
  let result = $state<HandoffResult | null>(null);
  let error = $state<string | null>(null);
  let status = $state<Record<string, 'applied' | 'skipped'>>({});
  let booked = $state<Record<string, boolean>>({});
  let withNotes = $state<Record<string, boolean>>({});
  // What the user had written when the answer was read, so "mine" stays visible after applying.
  let originals = $state<Record<string, Task>>({});

  function read() {
    error = null;
    try {
      result = parseHandoffAnswer(answer, prompt.context);
      for (const item of result.items) {
        withNotes[item.taskId] = Boolean(item.notes);
        const task = taskOf(item.taskId);
        if (task && !originals[item.taskId]) originals[item.taskId] = $state.snapshot(task) as Task;
      }
    } catch (e) {
      error = t('handoff.error', {
        reason: e instanceof HandoffParseError ? e.message : String(e),
      });
    }
  }

  function useSample() {
    answer = sampleHandoffAnswer(prompt.context, app.tasks, app.taskTypes, app.settings.language);
    read();
  }

  const rows = $derived(
    (result?.items ?? []).flatMap((item) => {
      const task = taskOf(item.taskId);
      const mine = originals[item.taskId] ?? task;
      if (!task || !mine) return [];
      // Already reviewed and nothing new to decide: only its place in the top 3 or day mattered.
      const { title, typeId, important, urgent } = item.suggestion;
      const same =
        title === mine.title &&
        (!typeId || typeId === mine.typeId) &&
        important === mine.important &&
        urgent === mine.urgent;
      if (mine.reviewedAt && same && !item.slot && !item.notes) return [];
      return [{ item, task, mine }];
    }),
  );

  const taskOf = (id: string) => app.tasks.find((x) => x.id === id);
  const typeName = (id?: string) => app.taskTypes.find((x) => x.id === id)?.name ?? '—';
  const prio = (f: { important: boolean; urgent: boolean }) =>
    t(`quadrant.${quadrantOf(f.important, f.urgent)}`);

  async function apply(item: HandoffItem) {
    const { title, typeId, important, urgent } = item.suggestion;
    await app.applyReview(
      item.taskId,
      { title, important, urgent, ...(typeId ? { typeId } : {}) },
      withNotes[item.taskId] ? item.notes : undefined,
    );
    status[item.taskId] = 'applied';
  }

  async function skip(item: HandoffItem) {
    await app.markReviewed(item.taskId);
    status[item.taskId] = 'skipped';
  }

  async function applyAll() {
    for (const { item } of rows) if (!status[item.taskId]) await apply(item);
    if (result?.top.length) await app.setTop(result.top);
  }

  const topSet = $derived(
    Boolean(result?.top.length) &&
      topTasks(app.tasks, app.today).length === result?.top.length &&
      result.top.every((id) => taskOf(id)?.topDate === app.today),
  );

  async function book(item: HandoffItem) {
    if (!item.slot) return;
    await app.book(item.taskId, item.slot);
    booked[item.taskId] = true;
  }
</script>

<Sheet title={t('handoff.title')} {onclose}>
  <section class="step">
    <h3>{t('handoff.step1')}</h3>
    <p class="faint">
      {app.calendarConnected ? t('handoff.contains') : t('handoff.containsNoCalendar')}
    </p>
    <ul class="names">
      {#each Object.values(prompt.context.refs) as id (id)}<li>{taskOf(id)?.title}</li>{/each}
    </ul>
    {#if prompt.omitted}<p class="faint">{t('handoff.omitted', { n: prompt.omitted })}</p>{/if}
    <CopyPrompt text={prompt.text} />
  </section>

  <section class="step">
    <h3>{t('handoff.step2')}</h3>
    <textarea class="input" bind:value={answer} placeholder={t('handoff.pastePlaceholder')}
    ></textarea>
    <div class="line">
      <button type="button" class="btn primary" disabled={!answer.trim()} onclick={read}>
        {t('handoff.read')}
      </button>
      {#if app.demo}
        <button type="button" class="btn small ghost sample" onclick={useSample}>
          {t('handoff.sample')} <em class="sim">{t('ai.simulated')}</em>
        </button>
      {/if}
    </div>
    {#if error}<p class="err" role="alert">{error}</p>{/if}
  </section>

  {#if result}
    <section class="step">
      <div class="line between">
        <h3>{t('handoff.step3')}</h3>
        <button type="button" class="btn small" onclick={applyAll}>{t('handoff.applyAll')}</button>
      </div>
      {#if result.summary}
        <p class="summary"><strong>{t('handoff.summary')}:</strong> {result.summary}</p>
      {/if}
      {#if result.top.length}
        <article class="item card">
          <strong>★ {t('top.title')}</strong>
          <ol class="names">
            {#each result.top as id (id)}<li>{taskOf(id)?.title}</li>{/each}
          </ol>
          {#if topSet}
            <span class="done">✓ {t('top.set')}</span>
          {:else}
            <button
              type="button"
              class="btn small primary"
              onclick={() => app.setTop(result?.top ?? [])}
            >
              {t('top.use')}
            </button>
          {/if}
        </article>
      {/if}
      {#if result.unknownIds.length}
        <p class="faint">{t('handoff.unknown', { ids: result.unknownIds.join(', ') })}</p>
      {/if}
      {#each rows as { item, task, mine } (item.taskId)}
        <article class="item card">
          <div class="grid">
            <span class="k">{t('ai.field.title')}</span>
            <span class="v mine">{mine.title}</span>
            <span class="v ai">{item.suggestion.title}</span>
            <span class="k">{t('ai.field.type')}</span>
            <span class="v mine">{typeName(mine.typeId)}</span>
            <span class="v ai">{typeName(item.suggestion.typeId ?? mine.typeId)}</span>
            <span class="k">{t('ai.field.priority')}</span>
            <span class="v mine">{prio(mine)}</span>
            <span class="v ai">{prio(item.suggestion)}</span>
          </div>
          {#if item.notes}
            <div class="notes">
              <span class="k">{t('handoff.notes')}</span>
              <p>{item.notes}</p>
              <label class="check">
                <input
                  type="checkbox"
                  bind:checked={withNotes[item.taskId]}
                  disabled={!!status[item.taskId]}
                />
                {t('handoff.addNotes')}
              </label>
            </div>
          {/if}
          {#if item.slotRejected}<p class="faint">{t('handoff.slotRejected')}</p>{/if}
          <div class="line">
            {#if status[item.taskId] === 'applied'}
              <span class="done">✓ {t('handoff.applied')}</span>
            {:else if status[item.taskId] === 'skipped'}
              <span class="done muted">{t('handoff.skipped')}</span>
            {:else}
              <button type="button" class="btn small primary" onclick={() => apply(item)}>
                {t('handoff.apply')}
              </button>
              <button type="button" class="btn small" onclick={() => skip(item)}>
                {t('handoff.skip')}
              </button>
            {/if}
            <span class="spacer"></span>
            {#if item.slot && app.calendarConnected}
              {#if booked[item.taskId] || task.scheduled?.date === app.today}
                <span class="done">
                  {t('handoff.booked', {
                    time: formatHHMM(task.scheduled?.start ?? item.slot.start),
                  })}
                </span>
              {:else}
                <button type="button" class="btn small slot" onclick={() => book(item)}>
                  {t('handoff.bookAt', { time: formatHHMM(item.slot.start) })}
                </button>
              {/if}
            {/if}
          </div>
        </article>
      {/each}
    </section>
  {/if}
</Sheet>

<style>
  .step {
    display: grid;
    gap: 0.5rem;
  }

  h3 {
    margin: 0;
    font-size: 0.95rem;
  }

  p {
    margin: 0;
  }

  .names {
    margin: 0;
    padding-left: 1.2rem;
    font-size: 0.88rem;
    color: var(--ink-2);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }

  .between {
    justify-content: space-between;
  }

  .spacer {
    flex: 1;
  }

  .err {
    color: var(--danger);
    font-size: 0.88rem;
  }

  .sim {
    font-style: normal;
    font-size: 0.7rem;
    background: #ede9fe;
    color: #5b21b6;
    padding: 0.05rem 0.4rem;
    border-radius: 6px;
  }

  .sample {
    color: #5b21b6;
  }

  .summary {
    font-size: 0.9rem;
    background: #f6f3fe;
    border-radius: 10px;
    padding: 0.5rem 0.7rem;
  }

  .item {
    padding: 0.75rem;
    display: grid;
    gap: 0.5rem;
  }

  .grid {
    display: grid;
    grid-template-columns: 4.4rem 1fr 1fr;
    gap: 0.3rem 0.6rem;
    font-size: 0.88rem;
  }

  .k {
    font-size: 0.76rem;
    color: var(--ink-3);
  }

  .v {
    overflow-wrap: anywhere;
  }

  .mine {
    color: var(--ink-2);
  }

  .ai {
    background: #f6f3fe;
    border-radius: 6px;
    padding: 0 0.3rem;
  }

  .notes {
    display: grid;
    gap: 0.25rem;
    font-size: 0.86rem;
  }

  .check {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    font-size: 0.82rem;
    color: var(--ink-2);
  }

  .done {
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--ok);
  }

  .slot {
    color: var(--ok);
    border-color: #b7d3bf;
    background: #f1f8f3;
  }
</style>
