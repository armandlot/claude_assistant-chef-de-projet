import { describe, expect, it } from 'vitest';
import { DEFAULT_TASK_TYPES } from '../domain/defaults';
import { parseHHMM as h } from '../domain/time';
import type { Task } from '../domain/types';
import {
  buildHandoffPrompt,
  HandoffParseError,
  parseHandoffAnswer,
  type HandoffInput,
} from './handoff';
import { sampleHandoffAnswer } from './handoffSample';

const task = (id: string, p: Partial<Task> = {}): Task => ({
  id,
  title: `rough title ${id}`,
  typeId: 'standard',
  dueDate: '2026-12-22',
  important: false,
  urgent: false,
  done: false,
  createdAt: 1,
  ...p,
});

const tasks = [
  task('a', { important: true, urgent: true, description: 'See CHK-142\nedge cases' }),
  task('b', { typeId: 'quick-win' }),
];

const withSchedule: HandoffInput = {
  day: '2026-12-22',
  language: 'en',
  tasks,
  types: DEFAULT_TASK_TYPES,
  defaultDurationMin: 60,
  schedule: {
    events: [
      { id: 'm1', title: 'Sprint review', start: h('10:00'), end: h('11:00') },
      { id: 'p1', title: 'Busy · P1', start: h('18:00'), end: h('19:00'), bookedByApp: true },
    ],
    protectedRanges: [{ start: h('12:00'), end: h('14:00') }],
    free: [
      { start: h('08:00'), end: h('10:00') },
      { start: h('14:00'), end: h('16:00') },
    ],
    bufferAfterMeetingMin: 10,
    workStart: h('08:00'),
    workEnd: h('19:00'),
  },
};

describe('buildHandoffPrompt', () => {
  it('shows work meetings by name and personal time only as "Busy (personal)"', () => {
    const { text } = buildHandoffPrompt(withSchedule);
    expect(text).toContain('10:00–11:00 Sprint review');
    expect(text).toContain('18:00–19:00 Busy (personal)');
    expect(text).toContain('12:00–14:00 Busy (personal)');
    expect(text).not.toContain('P1');
    expect(text).toContain('08:00–10:00 (120 min)');
  });

  it('lists tasks with short ids, durations and flattened notes', () => {
    const { text, context } = buildHandoffPrompt(withSchedule);
    expect(text).toContain('T1. "rough title a" | type: standard (60 min)');
    expect(text).toContain('Notes: See CHK-142 edge cases');
    expect(context.refs).toEqual({ T1: 'a', T2: 'b' });
    expect(context.durations).toEqual({ a: 60, b: 30 });
  });

  it('asks for no start time when no calendar is connected', () => {
    const { text, context } = buildHandoffPrompt({ ...withSchedule, schedule: undefined });
    expect(text).not.toContain('Free slots');
    expect(text).not.toContain('"start"');
    expect(context.free).toEqual([]);
  });

  it('explains the rhythm, feelings, bookings and earlier reviews', () => {
    const { text } = buildHandoffPrompt({
      ...withSchedule,
      tasks: [
        task('a', { feeling: 5, reviewedAt: 1 }),
        task('b', { scheduled: { date: '2026-12-22', start: h('09:00'), end: h('10:00') } }),
      ],
    });
    expect(text).toContain('Big task, 90 min (75 work + 15 break)');
    expect(text).toContain('how I feel about it: 5/5 (dreading it) | already reviewed');
    expect(text).toContain('already booked at 09:00');
    expect(text).toContain('on the hour or half hour only');
  });

  it('shows free time on the half-hour grid', () => {
    const schedule = {
      ...withSchedule.schedule!,
      free: [
        { start: h('09:10'), end: h('10:45') },
        { start: h('11:10'), end: h('11:30') },
      ],
    };
    const { text } = buildHandoffPrompt({ ...withSchedule, schedule });
    expect(text).toContain('- 09:30–10:30 (60 min)');
    expect(text).not.toContain('11:10');
  });

  it('asks for the top 3 only in the whole-day review', () => {
    expect(buildHandoffPrompt(withSchedule).text).not.toContain('"top"');
    const { text } = buildHandoffPrompt({ ...withSchedule, pickTop: true });
    expect(text).toContain('# My top 3 for today');
    expect(text).toContain('"top"');
  });

  it('caps the number of tasks and asks for the UI language', () => {
    const many = Array.from({ length: 23 }, (_, i) => task(`t${i}`));
    const p = buildHandoffPrompt({ ...withSchedule, tasks: many, language: 'fr' });
    expect(Object.keys(p.context.refs)).toHaveLength(20);
    expect(p.omitted).toBe(3);
    expect(p.text).toContain('in French');
  });
});

describe('parseHandoffAnswer', () => {
  const { context } = buildHandoffPrompt(withSchedule);

  it('reads a fenced answer, maps ids back and validates slots', () => {
    const answer = `Sure! Here you go:
\`\`\`json
{
  "format": "po-pocket-review", "version": 1,
  "summary": "Start with the epic.",
  "tasks": [
    { "id": "T1", "title": "Review CHK-142 edge cases", "typeId": "peer-check", "important": true, "urgent": true, "start": "08:00", "notes": "Done = cases listed in Jira." },
    { "id": "t2", "title": "Reply to vendor", "typeId": "nope", "important": false, "urgent": true, "start": "08:30" },
    { "id": "T9", "title": "ghost" },
  ]
}
\`\`\``;
    const r = parseHandoffAnswer(answer, context);
    expect(r.summary).toBe('Start with the epic.');
    expect(r.unknownIds).toEqual(['T9']);
    expect(r.items[0]).toEqual({
      taskId: 'a',
      suggestion: {
        title: 'Review CHK-142 edge cases',
        typeId: 'peer-check',
        important: true,
        urgent: true,
      },
      slot: { start: h('08:00'), end: h('09:00') },
      notes: 'Done = cases listed in Jira.',
    });
    // Overlaps T1 (08:00–09:00): rejected. Unknown type: dropped.
    expect(r.items[1]?.slotRejected).toBe(true);
    expect(r.items[1]?.suggestion.typeId).toBeUndefined();
  });

  it('rejects a start time outside free slots', () => {
    const r = parseHandoffAnswer('{"tasks":[{"id":"T1","title":"x","start":"09:30"}]}', context);
    expect(r.items[0]?.slot).toBeUndefined();
    expect(r.items[0]?.slotRejected).toBe(true);
  });

  it('reads the top 3: known ids, no duplicates, three at most', () => {
    const top = (json: string) =>
      parseHandoffAnswer(`{"top":${json},"tasks":[]}`, {
        ...context,
        refs: { T1: 'a', T2: 'b', T3: 'c', T4: 'd' },
      }).top;
    expect(top('["t2","T2","T9",4,"T1","T3","T4"]')).toEqual(['b', 'a', 'c']);
    expect(top('"T1"')).toEqual([]);
  });

  it('rejects a start off the half-hour grid', () => {
    const r = parseHandoffAnswer('{"tasks":[{"id":"T1","title":"x","start":"08:15"}]}', context);
    expect(r.items[0]?.slotRejected).toBe(true);
  });

  it('tolerates bare JSON, smart quotes and trailing commas; keeps the user title when missing', () => {
    const r = parseHandoffAnswer('{“tasks”: [{“id”: “T2”, “urgent”: true,},],}', context);
    expect(r.items[0]?.suggestion).toEqual({
      title: 'rough title b',
      typeId: undefined,
      important: false,
      urgent: true,
    });
  });

  it('explains unreadable answers', () => {
    const reason = (t: string) => {
      try {
        parseHandoffAnswer(t, context);
        return 'ok';
      } catch (e) {
        return e instanceof HandoffParseError ? e.message : 'other';
      }
    };
    expect(reason('I cannot help with that')).toBe('no-json');
    expect(reason('```json\n{oops\n```')).toBe('bad-json');
    expect(reason('{"summary":"hi"}')).toBe('no-tasks');
  });
});

describe('sampleHandoffAnswer (demo)', () => {
  it('produces an answer the parser accepts, with non-overlapping slots', () => {
    const { context } = buildHandoffPrompt(withSchedule);
    const r = parseHandoffAnswer(
      sampleHandoffAnswer(context, tasks, DEFAULT_TASK_TYPES, 'en'),
      context,
    );
    expect(r.items).toHaveLength(2);
    expect(r.items.every((i) => i.slot && !i.slotRejected)).toBe(true);
    expect(r.top).toEqual(['a', 'b']);
  });
});
