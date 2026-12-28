/** Pomodoro timer as pure data: every function takes the current time and returns a new state. */

export interface PomodoroConfig {
  focusMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  /** Focus sessions before each long break. */
  sessionsBeforeLong: number;
}

export type PomodoroPhase = 'focus' | 'short' | 'long';

export interface PomodoroState {
  phase: PomodoroPhase;
  /** Epoch ms when the phase ends, while running. */
  endsAt: number | null;
  /** Time left, while paused or not started. */
  remainingMs: number;
  /** Focus sessions finished since the last long break. */
  completed: number;
}

export const DEFAULT_POMODORO: PomodoroConfig = {
  focusMin: 25,
  shortBreakMin: 5,
  longBreakMin: 15,
  sessionsBeforeLong: 4,
};

const clamp = (v: number, min: number, max: number, fallback: number) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;

/** Keeps user input inside sensible bounds; empty or invalid fields fall back to the defaults. */
export function cleanConfig(c: PomodoroConfig): PomodoroConfig {
  const d = DEFAULT_POMODORO;
  return {
    focusMin: clamp(c.focusMin ?? NaN, 1, 180, d.focusMin),
    shortBreakMin: clamp(c.shortBreakMin ?? NaN, 1, 60, d.shortBreakMin),
    longBreakMin: clamp(c.longBreakMin ?? NaN, 1, 120, d.longBreakMin),
    sessionsBeforeLong: clamp(c.sessionsBeforeLong ?? NaN, 1, 12, d.sessionsBeforeLong),
  };
}

export function phaseMs(phase: PomodoroPhase, c: PomodoroConfig): number {
  const min = { focus: c.focusMin, short: c.shortBreakMin, long: c.longBreakMin }[phase];
  return min * 60_000;
}

export function initialPomodoro(c: PomodoroConfig): PomodoroState {
  return { phase: 'focus', endsAt: null, remainingMs: phaseMs('focus', c), completed: 0 };
}

export function remaining(s: PomodoroState, now: number): number {
  return s.endsAt === null ? s.remainingMs : Math.max(0, s.endsAt - now);
}

export function start(s: PomodoroState, now: number): PomodoroState {
  return s.endsAt === null ? { ...s, endsAt: now + s.remainingMs } : s;
}

export function pause(s: PomodoroState, now: number): PomodoroState {
  return s.endsAt === null ? s : { ...s, endsAt: null, remainingMs: remaining(s, now) };
}

/** Ready for the next focus session, waiting for the user to start it. */
function nextFocus(s: PomodoroState, c: PomodoroConfig): PomodoroState {
  return { ...initialPomodoro(c), completed: s.phase === 'long' ? 0 : s.completed };
}

export function skipBreak(s: PomodoroState, c: PomodoroConfig): PomodoroState {
  return s.phase === 'focus' ? s : nextFocus(s, c);
}

/**
 * Moves on when phases are over. A break starts by itself, from the moment the focus session really
 * ended (even if the phone was asleep); a focus session always waits for the user.
 */
export function advance(s: PomodoroState, c: PomodoroConfig, now: number): PomodoroState {
  let state = s;
  while (state.endsAt !== null && state.endsAt <= now) {
    if (state.phase === 'focus') {
      const completed = state.completed + 1;
      const phase = completed >= c.sessionsBeforeLong ? 'long' : 'short';
      const ms = phaseMs(phase, c);
      state = { phase, completed, remainingMs: ms, endsAt: state.endsAt + ms };
    } else state = nextFocus(state, c);
  }
  return state;
}
