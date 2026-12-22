import { personalCodeOf } from '../domain/labels';
import { fitsInFree } from '../domain/scheduling';
import { formatHHMM, parseHHMM } from '../domain/time';
import type { CalendarEvent, DateStr, Interval, Language, Task, TaskType } from '../domain/types';
import type { Suggestion } from './types';

/**
 * Copy-paste AI review ("handoff"): the app writes a prompt the user pastes into their own LLM
 * (any plan, free or paid), then reads the structured answer back. No key, no network call.
 */

export const HANDOFF_FORMAT = 'po-pocket-review';
export const HANDOFF_VERSION = 1;
const MAX_TASKS = 12;
const MAX_NOTES = 600;

export interface HandoffInput {
  day: DateStr;
  language: Language;
  tasks: readonly Task[];
  types: readonly TaskType[];
  defaultDurationMin: number;
  /** When a calendar is connected: the day's events and free slots. */
  schedule?: {
    events: readonly CalendarEvent[];
    protectedRanges: readonly Interval[];
    free: readonly Interval[];
    bufferAfterMeetingMin: number;
    workStart: number;
    workEnd: number;
  };
}

export interface HandoffContext {
  /** `T1` -> task id. */
  refs: Record<string, string>;
  /** Task id -> slot duration, to rebuild proposed slots. */
  durations: Record<string, number>;
  typeIds: string[];
  free: Interval[];
  fallbackTitles: Record<string, string>;
}

export interface HandoffPrompt {
  text: string;
  context: HandoffContext;
  /** Tasks left out because of the size cap. */
  omitted: number;
}

const yesNo = (b: boolean) => (b ? 'yes' : 'no');

function durationOf(task: Task, types: readonly TaskType[], fallback: number): number {
  return types.find((t) => t.id === task.typeId)?.durationMin ?? fallback;
}

/** Builds the prompt. Personal slots and protected ranges are shown only as "Busy (personal)". */
export function buildHandoffPrompt(input: HandoffInput): HandoffPrompt {
  const tasks = input.tasks.slice(0, MAX_TASKS);
  const refs: Record<string, string> = {};
  const durations: Record<string, number> = {};
  const fallbackTitles: Record<string, string> = {};
  const lang = input.language === 'fr' ? 'French' : 'English';
  const s = input.schedule;

  const lines: string[] = [];
  lines.push('# Role');
  lines.push(
    'You are a senior Product Owner coach who works with AI-augmented product builders. Help me turn my rough to-do items into clear, actionable tasks' +
      (s ? ' and fit them into my day.' : '.'),
  );
  lines.push('');
  lines.push('# Context');
  lines.push(`Date: ${input.day}.`);
  if (s) {
    lines.push(
      `Working hours: ${formatHHMM(s.workStart)}–${formatHHMM(s.workEnd)}. I keep ${s.bufferAfterMeetingMin} min free after each meeting.`,
    );
    lines.push('');
    lines.push('## My calendar today');
    const busy = [
      ...s.events
        .filter((e) => !e.allDay)
        .map((e) => ({
          start: e.start,
          end: e.end,
          label: personalCodeOf(e.title) !== undefined ? 'Busy (personal)' : e.title || 'Busy',
        })),
      ...s.protectedRanges.map((r) => ({ start: r.start, end: r.end, label: 'Busy (personal)' })),
    ].sort((a, b) => a.start - b.start);
    if (busy.length === 0) lines.push('- (no meetings)');
    for (const b of busy) lines.push(`- ${formatHHMM(b.start)}–${formatHHMM(b.end)} ${b.label}`);
    lines.push('');
    lines.push('## Free slots (the only times tasks can go)');
    if (s.free.length === 0) lines.push('- (none left today)');
    for (const f of s.free)
      lines.push(`- ${formatHHMM(f.start)}–${formatHHMM(f.end)} (${f.end - f.start} min)`);
  }
  lines.push('');
  lines.push('## Task types (id: name, slot duration)');
  for (const t of input.types) lines.push(`- ${t.id}: ${t.name}, ${t.durationMin} min`);
  lines.push('');
  lines.push('## Tasks to review');
  tasks.forEach((task, i) => {
    const ref = `T${i + 1}`;
    refs[ref] = task.id;
    durations[task.id] = durationOf(task, input.types, input.defaultDurationMin);
    fallbackTitles[task.id] = task.title;
    lines.push(
      `${ref}. "${task.title}" | type: ${task.typeId} (${durations[task.id]} min) | due: ${task.dueDate} | important: ${yesNo(task.important)} | urgent: ${yesNo(task.urgent)}`,
    );
    if (task.description?.trim())
      lines.push(`    Notes: ${task.description.trim().replace(/\s+/g, ' ').slice(0, MAX_NOTES)}`);
  });
  lines.push('');
  lines.push('# What to do, for each task');
  lines.push(
    '1. title: rewrite it to be clear and actionable, starting with a verb, max 80 characters. Keep the meaning; never invent facts.',
  );
  lines.push('2. typeId: the best matching type id from the list.');
  lines.push(
    '3. important / urgent (Eisenhower): important = moves a product goal or outcome forward; urgent = due within about two days or blocking someone.',
  );
  if (s) {
    lines.push(
      '4. start: a start time "HH:MM" so the whole task (its type duration) fits inside one free slot. Put "Do first" tasks (important and urgent) earliest, never overlap two tasks, use null if nothing fits.',
    );
  }
  lines.push(
    `${s ? 5 : 4}. notes (optional, short): what "done" looks like, the next concrete step, who to involve, or a risk. Leave it out if you have nothing useful.`,
  );
  lines.push('Finally, an optional one- or two-sentence summary of how to approach the day.');
  lines.push('');
  lines.push('# Answer format');
  lines.push(
    'Reply with exactly one ```json code block following this shape (keep the ids T1, T2…; I will paste it back into my app):',
  );
  lines.push('```json');
  lines.push(
    JSON.stringify(
      {
        format: HANDOFF_FORMAT,
        version: HANDOFF_VERSION,
        summary: '…',
        tasks: [
          {
            id: 'T1',
            title: '…',
            typeId: input.types[0]?.id ?? 'standard',
            important: true,
            urgent: false,
            ...(s ? { start: '09:00' } : {}),
            notes: '…',
          },
        ],
      },
      null,
      2,
    ),
  );
  lines.push('```');
  lines.push(`Write titles, notes and the summary in ${lang}.`);

  return {
    text: lines.join('\n'),
    context: {
      refs,
      durations,
      typeIds: input.types.map((t) => t.id),
      free: s ? [...s.free] : [],
      fallbackTitles,
    },
    omitted: Math.max(0, input.tasks.length - tasks.length),
  };
}

export interface HandoffItem {
  taskId: string;
  suggestion: Suggestion;
  /** Proposed slot, already checked against free time and the other proposals. */
  slot?: Interval;
  /** The model proposed a time that does not fit; it was dropped. */
  slotRejected?: boolean;
  notes?: string;
}

export interface HandoffResult {
  summary?: string;
  items: HandoffItem[];
  /** Ids in the answer that match no task in the prompt. */
  unknownIds: string[];
}

export class HandoffParseError extends Error {}

/** Pulls the JSON object out of a pasted answer: a ```json block if present, else the outermost braces. */
function extractJson(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const candidate = fenced?.[1] ?? text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
  if (!candidate.trim()) throw new HandoffParseError('no-json');
  const clean = candidate.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1');
  try {
    return JSON.parse(clean);
  } catch {
    throw new HandoffParseError('bad-json');
  }
}

/** Parses and validates the LLM's answer against the prompt's context. Nothing is applied here. */
export function parseHandoffAnswer(text: string, ctx: HandoffContext): HandoffResult {
  const data = extractJson(text) as { summary?: unknown; tasks?: unknown };
  if (typeof data !== 'object' || data === null || !Array.isArray(data.tasks))
    throw new HandoffParseError('no-tasks');

  const items: HandoffItem[] = [];
  const unknownIds: string[] = [];
  const booked: Interval[] = [];

  for (const raw of data.tasks as Record<string, unknown>[]) {
    const ref = typeof raw?.id === 'string' ? raw.id.trim().toUpperCase() : '';
    const taskId = ctx.refs[ref];
    if (!taskId) {
      if (ref) unknownIds.push(ref);
      continue;
    }
    if (items.some((i) => i.taskId === taskId)) continue;
    const title =
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim().slice(0, 200)
        : (ctx.fallbackTitles[taskId] ?? '');
    const typeId =
      typeof raw.typeId === 'string' && ctx.typeIds.includes(raw.typeId) ? raw.typeId : undefined;
    const item: HandoffItem = {
      taskId,
      suggestion: { title, typeId, important: raw.important === true, urgent: raw.urgent === true },
    };
    if (typeof raw.notes === 'string' && raw.notes.trim())
      item.notes = raw.notes.trim().slice(0, 2000);

    if (typeof raw.start === 'string' && raw.start.trim() && ctx.free.length) {
      try {
        const start = parseHHMM(raw.start);
        const slot = { start, end: start + (ctx.durations[taskId] ?? 30) };
        const overlaps = booked.some((b) => slot.start < b.end && b.start < slot.end);
        if (fitsInFree(slot, ctx.free) && !overlaps) {
          item.slot = slot;
          booked.push(slot);
        } else item.slotRejected = true;
      } catch {
        item.slotRejected = true;
      }
    }
    items.push(item);
  }

  const summary =
    typeof data.summary === 'string' && data.summary.trim() && data.summary.trim() !== '…'
      ? data.summary.trim().slice(0, 1000)
      : undefined;
  return { summary, items, unknownIds };
}
