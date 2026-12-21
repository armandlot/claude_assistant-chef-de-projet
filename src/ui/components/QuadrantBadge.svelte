<script lang="ts">
  import { quadrantOf } from '../../domain/eisenhower';
  import { t } from '../../i18n/i18n.svelte';

  let { important, urgent }: { important: boolean; urgent: boolean } = $props();
  const q = $derived(quadrantOf(important, urgent));
</script>

<span class="badge q-{q}">{t(`quadrant.${q}`)}</span>

<style>
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.75rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .badge::before {
    content: '';
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    background: currentColor;
  }

  .q-do {
    color: var(--q-do);
  }

  .q-plan {
    color: var(--q-plan);
  }

  .q-delegate {
    color: var(--q-delegate);
  }

  .q-drop {
    color: var(--q-drop);
  }
</style>
