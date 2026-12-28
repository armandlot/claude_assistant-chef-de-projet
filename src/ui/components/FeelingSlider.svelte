<script lang="ts">
  import type { Feeling } from '../../domain/types';
  import { t } from '../../i18n/i18n.svelte';
  import { FEELING_FACES } from '../feeling';

  let { value = $bindable() }: { value: Feeling | undefined } = $props();

  // Any touch sets a value, even on the middle position where the slider rests while unset.
  const set = (e: Event & { currentTarget: HTMLInputElement }) =>
    (value = Number(e.currentTarget.value) as Feeling);
</script>

<div class="field">
  <span class="label">
    {t('form.feeling')}
    {#if value}
      <button type="button" class="clear" onclick={() => (value = undefined)}>
        {t('form.feelingClear')}
      </button>
    {/if}
  </span>
  <div class={['line', { unset: !value }]}>
    <span aria-hidden="true">{FEELING_FACES[1]}</span>
    <input
      type="range"
      min="1"
      max="5"
      step="1"
      value={value ?? 3}
      aria-label={t('form.feeling')}
      aria-valuetext={value ? t(`feeling.${value}`) : t('form.feelingUnset')}
      oninput={set}
      onclick={set}
    />
    <span aria-hidden="true">{FEELING_FACES[5]}</span>
  </div>
  <small class="faint">
    {value ? `${FEELING_FACES[value]} ${t(`feeling.${value}`)}` : t('form.feelingUnset')}
  </small>
</div>

<style>
  .line {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    font-size: 1.3rem;
  }

  .unset {
    opacity: 0.5;
  }

  input {
    flex: 1;
    min-height: 2.2rem;
    accent-color: var(--brand);
  }

  .clear {
    border: 0;
    background: none;
    padding: 0 0.3rem;
    font: inherit;
    font-size: 0.8rem;
    color: var(--brand-2);
    text-decoration: underline;
    cursor: pointer;
  }
</style>
