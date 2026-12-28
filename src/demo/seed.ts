import { DEFAULT_SETTINGS, DEFAULT_TASK_TYPES } from '../domain/defaults';
import { personalSlotEvent } from '../domain/labels';
import { addDays, parseHHMM as h, toDateStr } from '../domain/time';
import type { CalendarEvent, Settings, Task } from '../domain/types';
import { DEMO_EVENTS_FLAG, type StoredDemoEvents } from '../calendar/demo';
import type { Db } from '../storage/db';
import * as repo from '../storage/repo';

const SEED_DAY_FLAG = 'demoSeedDay';

/** A typical PO day. All names are fictional. */
export function demoEvents(): CalendarEvent[] {
  const ev = (id: string, title: string, start: string, end: string): CalendarEvent => ({
    id,
    title,
    start: h(start),
    end: h(end),
  });
  return [
    ev('m1', 'Daily stand-up', '09:30', '09:45'),
    ev('m2', 'Backlog refinement · Checkout squad', '10:00', '11:00'),
    ev('m3', '1:1 with Engineering Manager', '11:30', '12:00'),
    ev('m4', 'Sprint review', '15:00', '16:00'),
    ev('m5', 'Stakeholder sync · Growth', '16:30', '17:00'),
    {
      id: 'p1',
      title: personalSlotEvent('P1').summary,
      start: h('18:00'),
      end: h('19:00'),
      bookedByApp: true,
    },
  ];
}

export function demoTasks(today: string, now = Date.now()): Task[] {
  let i = 0;
  const task = (p: Omit<Task, 'id' | 'createdAt' | 'done'>): Task => ({
    id: `demo-task-${++i}`,
    createdAt: now + i,
    done: false,
    ...p,
  });
  const d = (n: number) => addDays(today, n);
  return [
    task({
      title: 'Finalise the sprint goal with the team',
      typeId: 'team-project',
      dueDate: d(0),
      important: true,
      urgent: true,
    }),
    task({
      title: 'Review acceptance criteria for the checkout epic',
      description: 'Epic CHK-142. Check edge cases for saved cards and 3-D Secure.',
      typeId: 'standard',
      dueDate: d(0),
      important: true,
      urgent: true,
    }),
    task({
      title: 'Peer check: pricing page copy with Design',
      typeId: 'peer-check',
      dueDate: d(1),
      important: true,
      urgent: false,
    }),
    task({
      title: 'Prepare the stakeholder update for Thursday',
      feeling: 4,
      description: 'Reuse last sprint’s metrics slide. Link: https://example.com/metrics',
      typeId: 'big',
      dueDate: d(3),
      important: true,
      urgent: false,
    }),
    task({
      title: 'Write PRD draft: AI-assisted onboarding',
      feeling: 2,
      typeId: 'time-consuming',
      dueDate: d(7),
      startDate: d(-2),
      important: true,
      urgent: false,
    }),
    task({
      title: 'Answer the vendor questionnaire on data retention',
      feeling: 5,
      typeId: 'quick-win',
      dueDate: d(1),
      important: false,
      urgent: true,
    }),
    task({
      title: 'Reply to the analytics events thread',
      typeId: 'quick-win',
      dueDate: d(0),
      important: false,
      urgent: true,
    }),
    task({
      title: 'Tidy up old Jira labels',
      typeId: 'quick-win',
      dueDate: d(10),
      important: false,
      urgent: false,
    }),
  ];
}

export function demoSettings(): Settings {
  return {
    ...structuredClone(DEFAULT_SETTINGS),
    // Every day, so lunch is protected whenever a recruiter opens the demo.
    protectedRanges: [
      {
        id: 'lunch',
        label: 'Lunch',
        start: h('12:00'),
        end: h('14:00'),
        weekdays: [0, 1, 2, 3, 4, 5, 6],
      },
    ],
    legend: [
      { code: 'P1', meaning: 'Padel' },
      { code: 'R', meaning: 'Running' },
    ],
  };
}

/** (Re)writes the fictional day into the demo database. */
export async function seedDemo(db: Db, today = toDateStr(new Date())): Promise<void> {
  const language = (await repo.loadSettings(db)).language;
  await repo.wipe(db);
  await repo.saveSettings(db, { ...demoSettings(), language });
  await repo.setFlag(db, 'started', true);
  await repo.saveTaskTypes(db, DEFAULT_TASK_TYPES);
  for (const t of demoTasks(today)) await repo.putTask(db, t);
  const events: StoredDemoEvents = { day: today, events: demoEvents() };
  await repo.setFlag(db, DEMO_EVENTS_FLAG, events);
  await repo.setFlag(db, SEED_DAY_FLAG, today);
}

/** Seeds on first visit, and again when the demo is opened on a later day. */
export async function ensureDemoSeed(db: Db, today = toDateStr(new Date())): Promise<void> {
  if ((await repo.getFlag<string>(db, SEED_DAY_FLAG)) !== today) await seedDemo(db, today);
}
