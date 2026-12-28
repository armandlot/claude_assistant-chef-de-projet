<script lang="ts">
  import { quadrantOf } from '../../domain/eisenhower';
  import { addDays, weekdayOf } from '../../domain/time';
  import { t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';
  import Sheet from './Sheet.svelte';
  import AiCompare from './AiCompare.svelte';
  import MicButton from './MicButton.svelte';
  import { appendDictation } from '../../speech/dictation';
  import { AI_PROVIDERS } from '../../ai/providers';
  import { simulatedSuggestion } from '../../ai/simulated';
  import { suggestWithProvider } from '../../ai/suggest';
  import type { Suggestion } from '../../ai/types';
  import { buildHandoffPrompt, HandoffParseError, parseHandoffAnswer } from '../../ai/handoff';
  import CopyPrompt from './CopyPrompt.svelte';
  import FeelingSlider from './FeelingSlider.svelte';
  import { formatRhythm } from '../rhythm';
  import type { Task } from '../../domain/types';

  let { taskId }: { taskId: string | null } = $props();

  // Snapshot of the task being edited, taken once when the sheet opens.
  const initial = app.tasks.find((x) => x.id === taskId);

  let title = $state(initial?.title ?? '');
  let description = $state(initial?.description ?? '');
  let typeId = $state(initial?.typeId ?? app.taskTypes[1]?.id ?? app.taskTypes[0]?.id ?? '');
  let dueDate = $state(initial?.dueDate ?? app.today);
  let startDate = $state(initial?.startDate ?? '');
  let important = $state(initial?.important ?? false);
  let urgent = $state(initial?.urgent ?? false);
  let feeling = $state(initial?.feeling);
  let showMore = $state(Boolean(initial?.description || initial?.startDate));
  let submitted = $state(false);

  const quadrant = $derived(quadrantOf(important, urgent));

  // ---- AI review: on demand, one task, never overwrites silently ----
  const aiSettings = $derived(app.settings.ai?.apiKey ? app.settings.ai : undefined);
  let suggestion = $state<Suggestion | null>(null);
  let aiBusy = $state(false);
  let aiError = $state<string | null>(null);
  /** Where the current suggestion came from: own key, simulated, or copy-paste with the user's AI. */
  let source = $state<'key' | 'simulated' | 'handoff'>('simulated');
  /** True once a real AI (own key or copy-paste) reviewed this draft; the task leaves the morning prompt. */
  let reviewed = $state(false);

  // ---- Copy-paste review with the user's own AI, for this one task ----
  let handoffOpen = $state(false);
  let handoffAnswer = $state('');
  let handoffError = $state<string | null>(null);
  let handoffNotes = $state<string | null>(null);
  const draftTask = (): Task => ({
    id: 'draft',
    title,
    description,
    typeId,
    dueDate,
    important,
    urgent,
    feeling,
    done: false,
    createdAt: 0,
  });
  const handoffPrompt = $derived(
    handoffOpen
      ? buildHandoffPrompt({
          day: app.today,
          language: app.settings.language,
          tasks: [draftTask()],
          types: $state.snapshot(app.taskTypes),
          defaultDurationMin: app.settings.defaultDurationMin,
        })
      : null,
  );

  function readHandoff() {
    if (!handoffPrompt) return;
    handoffError = null;
    try {
      const item = parseHandoffAnswer(handoffAnswer, handoffPrompt.context).items[0];
      if (!item) throw new HandoffParseError('no-tasks');
      suggestion = item.suggestion;
      source = 'handoff';
      handoffNotes = item.notes ?? null;
      reviewed = true;
      handoffOpen = false;
      handoffAnswer = '';
    } catch (e) {
      handoffError = t('handoff.error', {
        reason: e instanceof HandoffParseError ? e.message : String(e),
      });
    }
  }

  function addNotes() {
    if (!handoffNotes) return;
    description = [description, handoffNotes].filter((x) => x.trim()).join('\n\n');
    showMore = true;
    handoffNotes = null;
  }

  async function review() {
    if (!title.trim()) {
      submitted = true;
      return;
    }
    aiBusy = true;
    aiError = null;
    const input = {
      title,
      description,
      types: app.taskTypes.map(({ id, name }) => ({ id, name })),
      language: app.settings.language,
    };
    try {
      suggestion = aiSettings
        ? await suggestWithProvider($state.snapshot(aiSettings), input)
        : simulatedSuggestion(input);
      source = aiSettings ? 'key' : 'simulated';
      if (aiSettings) reviewed = true;
    } catch (e) {
      aiError = e instanceof Error ? e.message : String(e);
    } finally {
      aiBusy = false;
    }
  }

  function applySuggestion(
    patch: Partial<{ title: string; typeId: string; important: boolean; urgent: boolean }>,
  ) {
    if (patch.title !== undefined) title = patch.title;
    if (patch.typeId !== undefined) typeId = patch.typeId;
    if (patch.important !== undefined) important = patch.important;
    if (patch.urgent !== undefined) urgent = patch.urgent;
  }

  const dueShortcuts = $derived.by(() => {
    const today = app.today;
    const wd = weekdayOf(today);
    const toFriday = (5 - wd + 7) % 7;
    const toNextMonday = (1 - wd + 7) % 7 || 7;
    return [
      { key: 'form.due.today', date: today },
      { key: 'form.due.tomorrow', date: addDays(today, 1) },
      { key: 'form.due.friday', date: addDays(today, toFriday) },
      { key: 'form.due.nextWeek', date: addDays(today, toNextMonday) },
    ] as const;
  });

  const close = () => (app.editing = null);

  async function save(e?: Event) {
    e?.preventDefault();
    submitted = true;
    if (!title.trim()) return;
    await app.saveTask({
      id: initial?.id,
      title,
      description,
      typeId,
      dueDate,
      startDate: startDate || undefined,
      important,
      urgent,
      feeling,
      scheduled: initial?.scheduled,
      reviewedAt: reviewed ? Date.now() : initial?.reviewedAt,
    });
    close();
  }

  async function remove() {
    if (!initial) return;
    await app.deleteTask(initial.id);
    close();
  }
</script>

<Sheet title={initial ? t('form.editTask') : t('form.newTask')} onclose={close}>
  <form id="task-form" class="form" onsubmit={save}>
    <label class="field">
      <span>{t('form.title')}</span>
      <span class="with-mic">
        <!-- svelte-ignore a11y_autofocus -->
        <input
          class="input title"
          bind:value={title}
          placeholder={t('form.titlePlaceholder')}
          autofocus={!initial}
          aria-invalid={submitted && !title.trim()}
          maxlength="200"
        />
        <MicButton ontext={(x) => (title = appendDictation(title, x))} />
      </span>
      {#if submitted && !title.trim()}<small class="err">{t('form.titleRequired')}</small>{/if}
    </label>

    {#if suggestion}
      <AiCompare
        mine={{ title, typeId, important, urgent }}
        {suggestion}
        providerLabel={source === 'key' && aiSettings
          ? AI_PROVIDERS[aiSettings.provider].label
          : source === 'handoff'
            ? t('handoff.yourAi')
            : 'AI'}
        simulated={source === 'simulated'}
        onapply={applySuggestion}
        ondismiss={() => (suggestion = null)}
      />
    {:else}
      <div class="ai-line">
        <button
          type="button"
          class="btn small ai"
          onclick={review}
          disabled={aiBusy || !title.trim()}
        >
          ✨ {aiBusy ? t('ai.reviewing') : aiSettings ? t('ai.review') : t('ai.reviewSimulated')}
        </button>
        {#if aiError}<small class="err" role="alert">
            {t('ai.error', { message: aiError })}
          </small>{/if}
        <button
          type="button"
          class="btn ghost small handoff-link"
          disabled={!title.trim()}
          onclick={() => (handoffOpen = !handoffOpen)}
        >
          {t('handoff.taskCopy')}
        </button>
        {#if handoffOpen && handoffPrompt}
          <div class="handoff">
            <p class="faint">{t('handoff.taskCopyHint')}</p>
            <CopyPrompt text={handoffPrompt.text} />
            <textarea
              class="input"
              bind:value={handoffAnswer}
              placeholder={t('handoff.pastePlaceholder')}></textarea>
            <button
              type="button"
              class="btn small primary"
              disabled={!handoffAnswer.trim()}
              onclick={readHandoff}
            >
              {t('handoff.read')}
            </button>
            {#if handoffError}<small class="err" role="alert">{handoffError}</small>{/if}
          </div>
        {/if}
      </div>
    {/if}
    {#if handoffNotes}
      <div class="notes-offer">
        <p><strong>{t('handoff.notes')}:</strong> {handoffNotes}</p>
        <button type="button" class="btn small" onclick={addNotes}>{t('handoff.addNotes')}</button>
      </div>
    {/if}

    <div class="field" role="group" aria-label={t('form.type')}>
      <span class="label">{t('form.type')}</span>
      <div class="chips">
        {#each app.taskTypes as type (type.id)}
          <button
            type="button"
            class="chip"
            aria-pressed={typeId === type.id}
            onclick={() => (typeId = type.id)}
          >
            {type.name}<small>{formatRhythm(type.durationMin)}</small>
          </button>
        {/each}
      </div>
    </div>

    <div class="field" role="group" aria-label={t('form.due')}>
      <span class="label">{t('form.due')}</span>
      <div class="chips">
        {#each dueShortcuts as s (s.key)}
          <button
            type="button"
            class="chip"
            aria-pressed={dueDate === s.date}
            onclick={() => (dueDate = s.date)}
          >
            {t(s.key)}
          </button>
        {/each}
        <input
          class="input date"
          type="date"
          bind:value={dueDate}
          required
          aria-label={t('form.due')}
        />
      </div>
    </div>

    <div class="field">
      <div class="toggles">
        <button
          type="button"
          class="toggle"
          aria-pressed={important}
          onclick={() => (important = !important)}
        >
          {t('form.important')}
        </button>
        <button
          type="button"
          class="toggle"
          aria-pressed={urgent}
          onclick={() => (urgent = !urgent)}
        >
          {t('form.urgent')}
        </button>
        <span class="quadrant q-{quadrant}">→ {t(`quadrant.${quadrant}`)}</span>
      </div>
    </div>

    <FeelingSlider bind:value={feeling} />

    <button type="button" class="btn ghost small more" onclick={() => (showMore = !showMore)}>
      {showMore ? t('form.less') : t('form.more')}
    </button>

    {#if showMore}
      <label class="field">
        <span>{t('form.description')}</span>
        <textarea
          class="input"
          bind:value={description}
          placeholder={t('form.descriptionPlaceholder')}></textarea>
      </label>
      <label class="field start">
        <span>{t('form.start')}</span>
        <input class="input" type="date" bind:value={startDate} max={dueDate} />
      </label>
    {/if}
  </form>

  {#snippet footer()}
    {#if initial}
      <button class="btn danger" type="button" onclick={remove}>{t('common.delete')}</button>
      <span style="flex:1"></span>
    {/if}
    <button class="btn" type="button" onclick={close}>{t('common.cancel')}</button>
    <button class="btn primary" type="submit" form="task-form">{t('common.save')}</button>
  {/snippet}
</Sheet>

<style>
  .form {
    display: grid;
    gap: 1rem;
  }

  .title {
    font-size: 1.05rem;
    font-weight: 600;
  }

  .err {
    color: var(--danger);
  }

  .with-mic {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
  }

  .ai-line {
    display: grid;
    gap: 0.3rem;
    justify-items: start;
  }

  .handoff-link {
    padding-left: 0;
    color: var(--brand-2);
  }

  .handoff {
    display: grid;
    gap: 0.5rem;
    width: 100%;
    padding: 0.75rem;
    border: 1px dashed #d9cdf3;
    border-radius: 12px;
  }

  .handoff p,
  .notes-offer p {
    margin: 0;
  }

  .notes-offer {
    display: grid;
    gap: 0.4rem;
    justify-items: start;
    font-size: 0.88rem;
    background: #f6f3fe;
    padding: 0.6rem 0.75rem;
    border-radius: 10px;
  }

  .ai {
    color: #5b21b6;
    border-color: #d9cdf3;
    background: #f6f3fe;
  }

  .date {
    width: auto;
    min-height: 36px;
    padding: 0.2rem 0.6rem;
    border-radius: 999px;
    font-size: 0.88rem;
  }

  .toggles {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .toggle {
    min-height: 40px;
    padding: 0.4rem 1rem;
    border-radius: 10px;
    border: 1.5px solid var(--line);
    background: #fff;
    font-weight: 600;
  }

  .toggle[aria-pressed='true'] {
    border-color: var(--brand);
    background: #e8eef6;
    color: var(--brand);
  }

  .toggle[aria-pressed='true']::before {
    content: '✓ ';
  }

  .quadrant {
    font-size: 0.82rem;
    font-weight: 600;
  }

  .q-do {
    color: var(--q-do);
  }

  .q-plan {
    color: var(--q-plan);
  }

  .q-delegate {
    color: var(--q-delegate);
  }

  .q-drop {
    color: var(--q-drop);
  }

  .more {
    justify-self: start;
    padding-left: 0;
    color: var(--brand-2);
  }

  .start {
    max-width: 14rem;
  }
</style>
