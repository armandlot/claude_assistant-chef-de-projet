<script lang="ts">
  import type { Task } from '../../domain/types';
  import { formatHHMM } from '../../domain/time';
  import { formatDay, formatDuration, t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';
  import { pomodoro } from '../state/pomodoro.svelte';
  import QuadrantBadge from './QuadrantBadge.svelte';
  import { FEELING_FACES } from '../feeling';

  let {
    task,
    onbook,
    star = false,
    starFull = false,
  }: {
    task: Task;
    onbook?: (task: Task) => void;
    /** Shows the star that adds the task to today's top 3. */
    star?: boolean;
    /** The top 3 is full: only its own tasks can be unstarred. */
    starFull?: boolean;
  } = $props();

  const isTop = $derived(task.topDate === app.today);

  const type = $derived(app.typeOf(task));
  const duration = $derived(app.durationOf(task));
  const due = $derived.by(() => {
    if (task.done) return null;
    if (task.dueDate < app.today) return { text: t('today.overdue'), cls: 'late' };
    if (task.dueDate === app.today) return { text: t('today.dueToday'), cls: 'soon' };
    return { text: t('today.dueOn', { date: formatDay(task.dueDate) }), cls: '' };
  });
  const bookedToday = $derived(task.scheduled?.date === app.today ? task.scheduled : undefined);
</script>

<li class={['row card', { done: task.done }]}>
  <button
    class="check"
    role="checkbox"
    aria-checked={task.done}
    aria-label={t('today.markDone')}
    onclick={() => app.setDone(task.id, !task.done)}
  >
    {#if task.done}<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path
          d="M5 12l5 5 9-10"
          fill="none"
          stroke="currentColor"
          stroke-width="3"
          stroke-linecap="round"
        />
      </svg>{/if}
  </button>
  <button class="main" onclick={() => (app.editing = task.id)}>
    <span class="title">{task.title}</span>
    <span class="meta">
      <QuadrantBadge important={task.important} urgent={task.urgent} />
      <span>· {type?.name ?? '—'} · {formatDuration(duration)}</span>
      {#if due}<span class="due {due.cls}">· {due.text}</span>{/if}
      {#if task.feeling && !task.done}
        <span title={t(`feeling.${task.feeling}`)}>· {FEELING_FACES[task.feeling]}</span>
      {/if}
    </span>
  </button>
  <div class="side">
    {#if !task.done}
      <button
        class={['play', { on: pomodoro.task?.id === task.id }]}
        aria-label={t('pomodoro.startTask')}
        title={t('pomodoro.startTask')}
        onclick={() => pomodoro.startTask(task.id)}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path d="M8 5l11 7-11 7z" fill="currentColor" />
        </svg>
      </button>
    {/if}
    {#if star && !task.done}
      <button
        class={['star', { on: isTop }]}
        aria-pressed={isTop}
        aria-label={t('top.toggle')}
        title={t('top.toggle')}
        disabled={starFull && !isTop}
        onclick={() => app.toggleTop(task.id)}
      >
        {isTop ? '★' : '☆'}
      </button>
    {/if}
    {#if bookedToday}
      <span class="booked" title={t('today.bookedAt', { time: formatHHMM(bookedToday.start) })}>
        {formatHHMM(bookedToday.start)}
      </span>
    {:else if onbook && !task.done}
      <button class="btn small" onclick={() => onbook(task)}>{t('today.book')}</button>
    {/if}
  </div>
</li>

<style>
  /* Start and star on one line, booking under them, so the title keeps its width. */
  .side {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.1rem 0.4rem;
    max-width: 5.6rem;
  }

  .play {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: #e8eef6;
    color: var(--brand);
    cursor: pointer;
  }

  .play.on {
    background: var(--brand);
    color: #fff;
  }

  .star {
    border: 0;
    background: none;
    min-width: 2.2rem;
    min-height: 2.75rem;
    padding: 0;
    font-size: 1.35rem;
    line-height: 1;
    color: var(--ink-3);
    cursor: pointer;
  }

  .star.on {
    color: #c77f0a;
  }

  .star:disabled {
    opacity: 0.3;
    cursor: default;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.65rem 0.75rem;
    list-style: none;
  }

  .check {
    flex: none;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 2px solid var(--line);
    background: #fff;
    display: grid;
    place-items: center;
    color: #fff;
    padding: 0;
  }

  .done .check {
    background: var(--ok);
    border-color: var(--ok);
  }

  .main {
    flex: 1;
    min-width: 0;
    text-align: left;
    background: none;
    border: none;
    padding: 0;
    display: grid;
    gap: 0.15rem;
  }

  .title {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .done .title {
    text-decoration: line-through;
    color: var(--ink-3);
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    font-size: 0.8rem;
    color: var(--ink-2);
  }

  .due.late {
    color: var(--danger);
    font-weight: 600;
  }

  .due.soon {
    color: var(--q-do);
  }

  .booked {
    flex: none;
    font-size: 0.85rem;
    font-weight: 700;
    color: var(--brand);
    background: #e8eef6;
    padding: 0.25rem 0.6rem;
    border-radius: 999px;
  }
</style>
