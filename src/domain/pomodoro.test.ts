import { describe, expect, it } from 'vitest';
import {
  advance,
  cleanConfig,
  DEFAULT_POMODORO,
  finishTask,
  initialPomodoro,
  pause,
  remaining,
  skipBreak,
  start,
  startTask,
} from './pomodoro';

const MIN = 60_000;
const c = { focusMin: 25, shortBreakMin: 5, longBreakMin: 15, sessionsBeforeLong: 2 };

describe('pomodoro', () => {
  it('pauses and resumes without losing time', () => {
    let s = start(initialPomodoro(c), 0);
    s = pause(s, 10 * MIN);
    expect(remaining(s, 99 * MIN)).toBe(15 * MIN);
    s = start(s, 100 * MIN);
    expect(s.endsAt).toBe(115 * MIN);
  });

  it('starts the break by itself, then waits before the next focus', () => {
    let s = advance(start(initialPomodoro(c), 0), c, 25 * MIN);
    expect(s).toMatchObject({ phase: 'short', completed: 1, endsAt: 30 * MIN });
    s = advance(s, c, 30 * MIN);
    expect(s).toMatchObject({ phase: 'focus', completed: 1, endsAt: null, remainingMs: 25 * MIN });
  });

  it('gives a long break after the chosen number of sessions, then starts a new cycle', () => {
    let s = advance(start({ ...initialPomodoro(c), completed: 1 }, 0), c, 25 * MIN);
    expect(s).toMatchObject({ phase: 'long', endsAt: 40 * MIN });
    s = skipBreak(s, c);
    expect(s).toMatchObject({ phase: 'focus', completed: 0, endsAt: null });
  });

  it('catches up after the phone slept through both phases', () => {
    const s = advance(start(initialPomodoro(c), 0), c, 500 * MIN);
    expect(s).toMatchObject({ phase: 'focus', completed: 1, endsAt: null });
  });

  it('stays on the task through breaks and resumes it', () => {
    let s = startTask(initialPomodoro(c), c, 'a', 0);
    s = pause(s, 10 * MIN);
    s = startTask(s, c, 'a', 20 * MIN);
    expect(s.endsAt).toBe(35 * MIN);
    s = advance(s, c, 40 * MIN);
    expect(s).toMatchObject({ phase: 'focus', completed: 1, endsAt: null, taskId: 'a' });
  });

  it('gives another task a full session and keeps the session count', () => {
    const s = startTask({ ...initialPomodoro(c), completed: 1, taskId: 'a' }, c, 'a', 0);
    expect(startTask(s, c, 'b', 10 * MIN)).toMatchObject({
      taskId: 'b',
      completed: 1,
      endsAt: 35 * MIN,
    });
  });

  it('starting a task during a break begins a focus session', () => {
    const s = advance(startTask(initialPomodoro(c), c, 'a', 0), c, 25 * MIN);
    expect(startTask(s, c, 'a', 26 * MIN)).toMatchObject({ phase: 'focus', endsAt: 51 * MIN });
  });

  it('finishing the task stops a focus session but not a break', () => {
    const s = startTask(initialPomodoro(c), c, 'a', 0);
    expect(finishTask(s, c)).toMatchObject({ phase: 'focus', endsAt: null, taskId: undefined });
    expect(finishTask(advance(s, c, 25 * MIN), c)).toMatchObject({
      phase: 'short',
      endsAt: 30 * MIN,
      taskId: undefined,
    });
  });

  it('bounds user input and falls back when a field is empty', () => {
    expect(
      cleanConfig({
        focusMin: 0,
        shortBreakMin: 999,
        longBreakMin: null as unknown as number,
        sessionsBeforeLong: 2.4,
      }),
    ).toEqual({
      focusMin: 1,
      shortBreakMin: 60,
      longBreakMin: DEFAULT_POMODORO.longBreakMin,
      sessionsBeforeLong: 2,
    });
  });
});
