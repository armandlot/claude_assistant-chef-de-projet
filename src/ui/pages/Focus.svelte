<script lang="ts">
  import type { PomodoroConfig } from '../../domain/pomodoro';
  import { t } from '../../i18n/i18n.svelte';
  import { pomodoro } from '../state/pomodoro.svelte';

  let config = $state<PomodoroConfig>({ ...pomodoro.config });

  const fields = [
    { key: 'focusMin', label: 'pomodoro.focusMin', max: 180 },
    { key: 'shortBreakMin', label: 'pomodoro.shortBreakMin', max: 60 },
    { key: 'longBreakMin', label: 'pomodoro.longBreakMin', max: 120 },
    { key: 'sessionsBeforeLong', label: 'pomodoro.sessionsBeforeLong', max: 12 },
  ] as const;

  async function save() {
    await pomodoro.configure($state.snapshot(config));
    config = { ...pomodoro.config };
  }

  const phase = $derived(pomodoro.state.phase);
  const total = $derived(pomodoro.config.sessionsBeforeLong);
  const done = $derived(Math.min(pomodoro.state.completed, total));
</script>

<header class="head"><h1>{t('pomodoro.title')}</h1></header>

<section class={['card', 'timer', phase]}>
  <p class="phase" role="status">{t(`pomodoro.phase.${phase}`)}</p>
  {#if pomodoro.task}<p class="task">{pomodoro.task.title}</p>{/if}
  <p class="clock" role="timer">{pomodoro.clock}</p>
  <p class="dots" role="img" aria-label={t('pomodoro.progress', { done, total })}>
    {#each { length: total }, i (i)}<span class={{ full: i < done }}></span>{/each}
  </p>
  {#if pomodoro.task && phase !== 'focus'}
    <p class="muted">{t('pomodoro.askDone')}</p>
  {/if}
  <div class="line">
    {#if pomodoro.running}
      <button class="btn big" onclick={() => pomodoro.pause()}>{t('pomodoro.pause')}</button>
    {:else}
      <button class="btn primary big" onclick={() => pomodoro.start()}>
        {t('pomodoro.start')}
      </button>
    {/if}
    {#if phase !== 'focus'}
      <button class="btn" onclick={() => pomodoro.skipBreak()}>{t('pomodoro.skipBreak')}</button>
    {/if}
    <button class="btn ghost" onclick={() => pomodoro.reset()}>{t('pomodoro.reset')}</button>
  </div>
  {#if pomodoro.task}
    <button class="btn" onclick={() => pomodoro.finishTask()}>✓ {t('pomodoro.taskDone')}</button>
  {/if}
</section>

<section class="card conf">
  {#each fields as f (f.key)}
    <label>
      <span>{t(f.label)}</span>
      <input
        class="input"
        type="number"
        inputmode="numeric"
        min="1"
        max={f.max}
        bind:value={config[f.key]}
        onchange={save}
      />
    </label>
  {/each}
  <p class="faint">{t('pomodoro.hint')}</p>
</section>

<style>
  .head {
    margin: 0.5rem 0 1rem;
  }

  .timer {
    display: grid;
    justify-items: center;
    gap: 0.6rem;
    padding: 1.5rem 1rem;
    text-align: center;
  }

  .timer.short,
  .timer.long {
    background: #f1f8f3;
  }

  p {
    margin: 0;
  }

  .phase {
    font-weight: 600;
    color: var(--ink-2);
  }

  .task {
    font-size: 1.15rem;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .clock {
    font-size: 4.5rem;
    font-weight: 700;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .dots {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.4rem;
  }

  .dots span {
    width: 0.7rem;
    height: 0.7rem;
    border-radius: 50%;
    border: 2px solid var(--brand);
  }

  .dots .full {
    background: var(--brand);
  }

  .line {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }

  .big {
    min-width: 8rem;
  }

  .conf {
    display: grid;
    gap: 0.6rem;
    padding: 1rem;
    margin-top: 1rem;
  }

  label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  label .input {
    width: 5.5rem;
    text-align: right;
  }
</style>
