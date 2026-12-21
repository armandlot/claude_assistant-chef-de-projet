<script lang="ts">
  import { legendMeaning } from '../../domain/labels';
  import { protectedRangesForDay } from '../../domain/scheduling';
  import { formatHHMM } from '../../domain/time';
  import type { Interval } from '../../domain/types';
  import { formatDuration, t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';

  let { free }: { free: Interval[] } = $props();

  type Item =
    | {
        kind: 'meeting' | 'booked' | 'personal';
        id: string;
        start: number;
        end: number;
        title: string;
        note?: string;
        taskId?: string;
      }
    | { kind: 'protected'; id: string; start: number; end: number; title: string }
    | { kind: 'free'; id: string; start: number; end: number };

  const PERSONAL = /^Busy · (.+)$/;

  const items = $derived.by<Item[]>(() => {
    const list: Item[] = [];
    for (const e of app.events) {
      if (e.allDay) continue;
      const task = app.tasks.find((x) => x.scheduled?.eventId === e.id);
      const personal = PERSONAL.exec(e.title);
      if (task)
        list.push({
          kind: 'booked',
          id: e.id,
          start: e.start,
          end: e.end,
          title: task.title,
          taskId: task.id,
        });
      else if (personal?.[1])
        list.push({
          kind: 'personal',
          id: e.id,
          start: e.start,
          end: e.end,
          title: e.title,
          note: legendMeaning(app.settings.legend, personal[1]),
        });
      else
        list.push({
          kind: e.bookedByApp ? 'booked' : 'meeting',
          id: e.id,
          start: e.start,
          end: e.end,
          title: e.title,
        });
    }
    for (const r of protectedRangesForDay(app.settings.protectedRanges, app.today)) {
      list.push({ kind: 'protected', id: `p-${r.id}`, start: r.start, end: r.end, title: r.label });
    }
    for (const f of free)
      list.push({ kind: 'free', id: `f-${f.start}`, start: f.start, end: f.end });
    return list.sort((a, b) => a.start - b.start || a.end - b.end);
  });
</script>

<ol class="timeline">
  {#each items as item (item.id)}
    <li class="item {item.kind}">
      <time>{formatHHMM(item.start)}</time>
      <div class="block">
        {#if item.kind === 'free'}
          <span>{t('today.free', { n: item.end - item.start })}</span>
          <span class="range">{formatHHMM(item.start)}–{formatHHMM(item.end)}</span>
        {:else if item.kind === 'protected'}
          <span>🔒 {item.title}</span>
          <span class="range">{t('today.protected')} · {formatHHMM(item.end)}</span>
        {:else}
          <span class="title">{item.title}</span>
          <span class="range">
            {formatHHMM(item.start)}–{formatHHMM(item.end)} · {formatDuration(
              item.end - item.start,
            )}
            {#if item.kind === 'personal' && item.note}<em
                class="private"
                title="Only visible on this device"
              >
                ({item.note})
              </em>{/if}
          </span>
          {#if item.kind === 'booked' && item.taskId}
            <button class="btn small ghost x" onclick={() => app.unbook(item.taskId!)}>
              {t('today.unbook')}
            </button>
          {:else if item.kind === 'personal'}
            <button class="btn small ghost x" onclick={() => app.deleteEvent(item.id)}>
              {t('common.remove')}
            </button>
          {/if}
        {/if}
      </div>
    </li>
  {/each}
</ol>

<style>
  .timeline {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 0.35rem;
  }

  .item {
    display: grid;
    grid-template-columns: 3.2rem 1fr;
    align-items: stretch;
    gap: 0.5rem;
  }

  time {
    font-variant-numeric: tabular-nums;
    font-size: 0.8rem;
    color: var(--ink-3);
    padding-top: 0.55rem;
    text-align: right;
  }

  .block {
    position: relative;
    display: grid;
    gap: 0.1rem;
    padding: 0.45rem 0.75rem;
    border-radius: 10px;
    background: var(--card);
    border-left: 4px solid var(--line);
    font-size: 0.9rem;
    box-shadow: var(--shadow);
  }

  .title {
    font-weight: 600;
    padding-right: 4.5rem;
  }

  .range {
    font-size: 0.78rem;
    color: var(--ink-2);
  }

  .meeting .block {
    border-left-color: #94a3b8;
  }

  .booked .block {
    border-left-color: var(--brand);
    background: #eef3f9;
  }

  .personal .block {
    border-left-color: #7c3aed;
    background: #f4f0fb;
  }

  .private {
    color: #6d28d9;
    font-style: normal;
    margin-left: 0.3rem;
  }

  .protected .block {
    box-shadow: none;
    background: repeating-linear-gradient(135deg, #f1efe8 0 8px, #e9e6dc 8px 16px);
    border-left-color: var(--accent);
  }

  .free .block {
    box-shadow: none;
    background: transparent;
    border: 1.5px dashed #c9d6c9;
    color: var(--ok);
    display: flex;
    justify-content: space-between;
    font-weight: 600;
  }

  .x {
    position: absolute;
    right: 0.3rem;
    top: 0.3rem;
  }
</style>
