<script lang="ts" module>
  // Stack of open sheets, so Escape only closes the topmost one (dialogs can open over the form).
  const stack: symbol[] = [];

  /** Moves the sheet to <body> so a sheet opened from inside another is never clipped by it. */
  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy: () => node.remove() };
  }
</script>

<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Snippet } from 'svelte';
  import { t } from '../../i18n/i18n.svelte';

  let {
    title,
    onclose,
    children,
    footer,
  }: { title: string; onclose: () => void; children: Snippet; footer?: Snippet } = $props();

  const me = Symbol('sheet');
  stack.push(me);
  onDestroy(() => stack.splice(stack.indexOf(me), 1));

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && stack[stack.length - 1] === me) onclose();
  }
</script>

<svelte:window {onkeydown} />

<div class="layer" use:portal>
  <div class="backdrop" onclick={onclose} aria-hidden="true"></div>
  <div class="sheet" role="dialog" aria-modal="true" aria-label={title}>
    <header>
      <h2>{title}</h2>
      <button
        type="button"
        class="btn ghost small"
        onclick={onclose}
        aria-label={t('common.close')}
      >
        ✕
      </button>
    </header>
    <div class="body">{@render children()}</div>
    {#if footer}<footer>{@render footer()}</footer>{/if}
  </div>
</div>

<style>
  /* Each sheet is its own layer, so a sheet opened later fully covers the earlier one. */
  .layer {
    position: fixed;
    inset: 0;
    z-index: 40;
  }

  .backdrop {
    position: fixed;
    inset: 0;
    background: rgb(23 32 43 / 38%);
  }

  .sheet {
    position: fixed;
    left: 50%;
    bottom: 0;
    transform: translateX(-50%);
    width: min(640px, 100%);
    max-height: 92dvh;
    display: flex;
    flex-direction: column;
    background: var(--paper);
    border-radius: 20px 20px 0 0;
    box-shadow: 0 -8px 30px rgb(23 32 43 / 18%);
    animation: up 160ms ease-out;
  }

  @keyframes up {
    from {
      transform: translate(-50%, 24px);
      opacity: 0.6;
    }
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 1rem 1rem 0.4rem;
  }

  .body {
    overflow-y: auto;
    padding: 0.4rem 1rem 1rem;
    display: grid;
    gap: 1rem;
  }

  footer {
    display: flex;
    gap: 0.5rem;
    justify-content: flex-end;
    padding: 0.75rem 1rem calc(0.75rem + env(safe-area-inset-bottom));
    border-top: 1px solid var(--line);
    background: var(--card);
  }

  @media (min-width: 700px) {
    .sheet {
      bottom: auto;
      top: 6vh;
      border-radius: 20px;
      max-height: 88vh;
    }
  }
</style>
