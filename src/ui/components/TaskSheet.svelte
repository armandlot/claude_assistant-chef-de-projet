<script lang="ts">
  import { quadrantOf } from '../../domain/eisenhower';
  import { addDays, weekdayOf } from '../../domain/time';
  import { formatDuration, t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';
  import Sheet from './Sheet.svelte';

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
  let showMore = $state(Boolean(initial?.description || initial?.startDate));
  let submitted = $state(false);

  const quadrant = $derived(quadrantOf(important, urgent));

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
      scheduled: initial?.scheduled,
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
      <!-- svelte-ignore a11y_autofocus -->
      <input
        class="input title"
        bind:value={title}
        placeholder={t('form.titlePlaceholder')}
        autofocus={!initial}
        aria-invalid={submitted && !title.trim()}
        maxlength="200"
      />
      {#if submitted && !title.trim()}<small class="err">{t('form.titleRequired')}</small>{/if}
    </label>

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
            {type.name}<small>{formatDuration(type.durationMin)}</small>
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
