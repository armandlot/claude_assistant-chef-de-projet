<script lang="ts">
  import { computeFreeSlots } from '../../domain/scheduling';
  import { sortedTasksForDay } from '../../domain/sorting';
  import type { Interval, Task } from '../../domain/types';
  import { createGoogleCalendar, googleCalendarAvailable } from '../../calendar/google';
  import { DemoCalendar } from '../../calendar/demo';
  import { formatDay, formatDuration, t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';
  import TaskRow from '../components/TaskRow.svelte';
  import DayTimeline from '../components/DayTimeline.svelte';
  import SlotPicker from '../components/SlotPicker.svelte';
  import Sheet from '../components/Sheet.svelte';
  import HandoffSheet from '../components/HandoffSheet.svelte';
  import CalendarLinkSheet from '../components/CalendarLinkSheet.svelte';

  const tasks = $derived(sortedTasksForDay(app.tasks, app.today));
  const workMinutes = $derived(tasks.reduce((sum, x) => sum + app.durationOf(x), 0));
  const meetings = $derived(app.events.filter((e) => !e.allDay && !e.bookedByApp));

  // "Now" only matters for the real app; the demo day is always fully plannable.
  const nowMinutes = () => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  };

  const free = $derived<Interval[]>(
    app.calendarConnected
      ? computeFreeSlots({
          events: app.events,
          protectedRanges: app.settings.protectedRanges,
          day: app.today,
          bufferAfterMeetingMin: app.settings.bufferAfterMeetingMin,
          workStart: app.settings.workStart,
          workEnd: app.settings.workEnd,
          notBefore: app.demo ? undefined : nowMinutes(),
          minDurationMin: 15,
        })
      : [],
  );
  const freeMinutes = $derived(free.reduce((s, f) => s + f.end - f.start, 0));

  const greeting = $derived.by(() => {
    const h = new Date().getHours();
    return t(
      h < 12
        ? 'today.greeting.morning'
        : h < 18
          ? 'today.greeting.afternoon'
          : 'today.greeting.evening',
    );
  });

  // Tasks no AI has reviewed yet: they go into the copy-paste prompt.
  const unreviewed = $derived(
    tasks.filter((x) => !x.reviewedAt && x.scheduled?.date !== app.today),
  );
  let handoffOpen = $state(false);

  let bookingTask = $state<Task | null>(null);
  let personalOpen = $state(false);
  let personalCode = $state('');
  let personalDuration = $state(60);
  let personalPicking = $state(false);
  let syncing = $state(false);
  let linkOpen = $state(false);

  async function sync() {
    // Real app: the user's own calendar link. The demo uses its simulated calendar.
    if (!app.demo) {
      if (app.settings.calendarLink?.url) await app.reconnectCalendarLink();
      // No link yet, or the saved one no longer answers: open the setup, which shows the reason.
      if (!app.calendarConnected) linkOpen = true;
      return;
    }
    syncing = true;
    await app.connectCalendar(new DemoCalendar(app.db));
    syncing = false;
  }

  async function signInWithGoogle() {
    const provider = createGoogleCalendar();
    if (provider) await app.connectCalendar(provider);
  }

  async function pickTaskSlot(slot: Interval) {
    const task = bookingTask;
    bookingTask = null;
    if (task) await app.book(task.id, slot);
  }

  async function pickPersonalSlot(slot: Interval) {
    personalPicking = false;
    personalOpen = false;
    await app.bookPersonal(personalCode, slot);
  }

  function openPersonal() {
    personalCode = app.settings.legend[0]?.code ?? '';
    personalOpen = true;
  }
</script>

<header class="head">
  <p class="faint">{formatDay(app.today)}</p>
  <h1>{greeting}</h1>
  <p class="muted summary">
    {#if app.calendarConnected}
      {t('today.summaryWithMeetings', {
        meetings: meetings.length,
        tasks: tasks.length,
        free: formatDuration(freeMinutes),
      })}
    {:else}
      {t('today.summary', { tasks: tasks.length, minutes: formatDuration(workMinutes) })}
    {/if}
  </p>
</header>

{#if app.error}
  <p class="error-banner" role="alert">{t('today.error', { message: app.error })}</p>
{/if}

{#if unreviewed.length}
  <section class="handoff card">
    <h2>✨ {t('handoff.cta.title')}</h2>
    <p class="muted">{t('handoff.cta.body', { n: unreviewed.length })}</p>
    <button class="btn accent" onclick={() => (handoffOpen = true)}>
      {t('handoff.cta.button')}
    </button>
  </section>
{/if}

{#if app.calendarConnected}
  <section class="section">
    <div class="section-head">
      <h2>{t('today.dayTitle')}</h2>
      <button class="btn small" onclick={openPersonal}>{t('today.bookPersonal')}</button>
    </div>
    <DayTimeline {free} />
  </section>
{/if}

<section class="section">
  <div class="section-head"><h2>{t('today.listTitle')}</h2></div>
  {#if tasks.length === 0}
    <p class="muted empty">{t('today.empty')}</p>
  {:else}
    <ul class="list">
      {#each tasks as task (task.id)}
        <TaskRow {task} onbook={app.calendarConnected ? (x) => (bookingTask = x) : undefined} />
      {/each}
    </ul>
  {/if}
</section>

<footer class="sync">
  {#if app.calendarConnected && app.calendar}
    <p class="faint">
      {t('today.connectedTo', {
        name: app.calendar.simulated ? t('demo.simulatedCalendar') : app.calendar.label,
      })}
      · <button class="link" onclick={() => app.refreshEvents()}>{t('today.refresh')}</button>
      ·
      <button class="link" onclick={() => app.disconnectCalendar()}>{t('today.disconnect')}</button>
    </p>
  {:else}
    <button class="btn primary block" onclick={sync} disabled={syncing}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <rect
          x="3"
          y="5"
          width="18"
          height="16"
          rx="3"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
        /><path
          d="M3 10h18M8 3v4M16 3v4"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
      </svg>
      {t('today.sync')}
    </button>
    <p class="faint center">{t('today.syncHint')}</p>
    {#if !app.demo && googleCalendarAvailable()}
      <p class="faint center">
        <button class="link" onclick={signInWithGoogle}>{t('settings.connect')}</button>
      </p>
    {/if}
  {/if}
</footer>

{#if linkOpen}<CalendarLinkSheet onclose={() => (linkOpen = false)} />{/if}

{#if handoffOpen}
  <HandoffSheet tasks={unreviewed} {free} onclose={() => (handoffOpen = false)} />
{/if}

{#if bookingTask}
  <SlotPicker
    title={t('today.pickSlot', { title: bookingTask.title, n: app.durationOf(bookingTask) })}
    {free}
    duration={app.durationOf(bookingTask)}
    onpick={pickTaskSlot}
    onclose={() => (bookingTask = null)}
  />
{/if}

{#if personalOpen && !personalPicking}
  <Sheet title={t('today.bookPersonal')} onclose={() => (personalOpen = false)}>
    {#if app.settings.legend.length === 0}
      <p class="muted">{t('today.personalNoLegend')}</p>
      <button
        class="btn"
        onclick={() => {
          personalOpen = false;
          app.navigate('settings');
        }}
      >
        {t('nav.settings')} →
      </button>
    {:else}
      <div class="field">
        <span class="label">{t('today.personalCode')}</span>
        <div class="chips">
          {#each app.settings.legend as entry (entry.code)}
            <button
              class="chip"
              aria-pressed={personalCode === entry.code}
              onclick={() => (personalCode = entry.code)}
            >
              {entry.code}<small>{entry.meaning}</small>
            </button>
          {/each}
        </div>
      </div>
      <div class="field">
        <span class="label">{t('today.personalDuration')}</span>
        <div class="chips">
          {#each [30, 60, 90, 120] as n (n)}
            <button
              class="chip"
              aria-pressed={personalDuration === n}
              onclick={() => (personalDuration = n)}
            >
              {formatDuration(n)}
            </button>
          {/each}
        </div>
      </div>
      <p class="faint">{t('today.personalHint', { code: personalCode })}</p>
      <button class="btn primary" disabled={!personalCode} onclick={() => (personalPicking = true)}>
        {t('today.book')} →
      </button>
    {/if}
  </Sheet>
{/if}

{#if personalPicking}
  <SlotPicker
    title={`${t('today.bookPersonal')} · ${personalCode}`}
    hint={t('today.personalHint', { code: personalCode })}
    {free}
    duration={personalDuration}
    onpick={pickPersonalSlot}
    onclose={() => (personalPicking = false)}
  />
{/if}

<style>
  .head {
    display: grid;
    gap: 0.2rem;
    margin: 0.5rem 0 1.2rem;
  }

  .summary {
    margin: 0;
  }

  .head p {
    margin: 0;
  }

  .section {
    margin-bottom: 1.5rem;
  }

  .handoff {
    display: grid;
    gap: 0.5rem;
    justify-items: start;
    padding: 1rem;
    margin-bottom: 1.5rem;
    border: 1.5px solid #d9cdf3;
    background: linear-gradient(135deg, #fff, #f6f3fe);
  }

  .handoff p {
    margin: 0;
    font-size: 0.9rem;
  }

  .section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.6rem;
  }

  .list {
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.5rem;
  }

  .empty {
    padding: 1.5rem;
    text-align: center;
    border: 1.5px dashed var(--line);
    border-radius: var(--radius);
  }

  .sync {
    display: grid;
    gap: 0.4rem;
    margin-top: 1rem;
  }

  .center {
    text-align: center;
    margin: 0;
  }

  .link {
    border: none;
    background: none;
    padding: 0;
    color: var(--brand-2);
    text-decoration: underline;
    font-size: inherit;
  }
</style>
