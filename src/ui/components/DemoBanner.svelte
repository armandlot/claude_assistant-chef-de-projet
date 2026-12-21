<script lang="ts">
  import { t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';
  import { seedDemo } from '../../demo/seed';
  import { DemoCalendar } from '../../calendar/demo';

  let busy = $state(false);

  async function reset() {
    busy = true;
    app.disconnectCalendar();
    await seedDemo(app.db);
    await app.reload();
    await app.connectCalendar(new DemoCalendar(app.db));
    busy = false;
  }

  const realAppHref = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('demo');
    url.hash = '';
    return url.toString();
  };
</script>

<div class="banner" role="status">
  <span class="tag">DEMO</span>
  <span class="text">{t('demo.banner')}</span>
  <span class="actions">
    <button class="btn small" onclick={reset} disabled={busy}>{t('demo.reset')}</button>
    <a class="btn small ghost" href={realAppHref()}>{t('demo.leave')}</a>
  </span>
</div>

<style>
  .banner {
    position: sticky;
    top: 0;
    z-index: 30;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.6rem;
    padding: 0.5rem 1rem;
    background: #fff6e5;
    border-bottom: 1px solid #f1d9a8;
    font-size: 0.85rem;
  }

  .tag {
    font-weight: 800;
    letter-spacing: 0.08em;
    font-size: 0.72rem;
    background: var(--accent);
    color: #241a05;
    padding: 0.1rem 0.45rem;
    border-radius: 6px;
  }

  .text {
    flex: 1 1 14rem;
  }

  .actions {
    display: flex;
    gap: 0.3rem;
  }

  .actions a {
    text-decoration: none;
  }
</style>
