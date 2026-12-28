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
  type PomodoroConfig,
  type PomodoroState,
} from '../../domain/pomodoro';
import { getFlag, setFlag } from '../../storage/repo';
import { app } from './app.svelte';

const FLAG = 'pomodoro';

/** Drives the Pomodoro timer: ticking, saving, sound, vibration and keeping the screen on. */
class Pomodoro {
  state = $state<PomodoroState>(initialPomodoro(DEFAULT_POMODORO));
  now = $state(Date.now());

  readonly running = $derived(this.state.endsAt !== null);
  readonly remainingMs = $derived(remaining(this.state, this.now));
  /** The open task being worked on; ignored once deleted or finished elsewhere. */
  readonly task = $derived(app.tasks.find((x) => x.id === this.state.taskId && !x.done));
  /** Time left as `mm:ss`. */
  readonly clock = $derived.by(() => {
    const s = Math.ceil(this.remainingMs / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  });

  #timer: ReturnType<typeof setInterval> | undefined;
  #audio: AudioContext | undefined;
  #lock: WakeLockSentinel | undefined;

  get config(): PomodoroConfig {
    return cleanConfig(app.settings.pomodoro);
  }

  /** Restores a timer left running or paused when the app was closed. */
  async init(): Promise<void> {
    const saved = await getFlag<PomodoroState>(app.db, FLAG);
    this.state = saved ?? initialPomodoro(this.config);
    this.tick(true);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.tick();
    });
  }

  start(): void {
    this.#prepareSound();
    this.#set(start(this.state, Date.now()));
  }

  /** "Start" on a task: runs the timer for it and opens the Focus page. */
  startTask(taskId: string): void {
    this.#prepareSound();
    this.#set(startTask(this.state, this.config, taskId, Date.now()));
    window.location.hash = '#/focus';
  }

  async finishTask(): Promise<void> {
    const task = this.task;
    this.#set(finishTask(this.state, this.config));
    if (task) await app.setDone(task.id, true);
  }

  pause(): void {
    this.#set(pause(this.state, Date.now()));
  }

  skipBreak(): void {
    this.#set(skipBreak(this.state, this.config));
  }

  reset(): void {
    this.#set(initialPomodoro(this.config));
  }

  /** Saves the durations. A timer that has not started yet takes them at once. */
  async configure(config: PomodoroConfig): Promise<void> {
    const before = this.config;
    const untouched =
      this.state.phase === 'focus' &&
      !this.running &&
      this.state.remainingMs === before.focusMin * 60_000;
    await app.updateSettings({ pomodoro: cleanConfig(config) });
    if (untouched) this.#set({ ...this.state, remainingMs: this.config.focusMin * 60_000 });
  }

  tick(silent = false): void {
    this.now = Date.now();
    const next = advance(this.state, this.config, this.now);
    if (next !== this.state) {
      if (!silent) this.#alert();
      this.#set(next);
    } else this.#sync();
  }

  /** Browsers only allow sound after a tap, so the audio is prepared then. */
  #prepareSound(): void {
    try {
      this.#audio ??= new AudioContext();
      void this.#audio.resume();
    } catch {
      // No sound on this browser: the timer still works.
    }
  }

  #set(state: PomodoroState): void {
    this.now = Date.now();
    this.state = state;
    void setFlag(app.db, FLAG, $state.snapshot(state));
    this.#sync();
  }

  /** Runs the interval and holds the screen lock only while the timer runs. */
  #sync(): void {
    if (this.running) {
      this.#timer ??= setInterval(() => this.tick(), 500);
      if (document.visibilityState === 'visible' && (!this.#lock || this.#lock.released))
        void navigator.wakeLock
          ?.request('screen')
          .then((lock) => {
            if (this.running) this.#lock = lock;
            else void lock.release();
          })
          .catch(() => {});
    } else {
      clearInterval(this.#timer);
      this.#timer = undefined;
      void this.#lock?.release();
      this.#lock = undefined;
    }
  }

  #alert(): void {
    navigator.vibrate?.([200, 100, 200]);
    const ctx = this.#audio;
    if (!ctx) return;
    for (const [i, freq] of [660, 880].entries()) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = ctx.currentTime + i * 0.25;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.2, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.4);
    }
  }
}

export const pomodoro = new Pomodoro();
