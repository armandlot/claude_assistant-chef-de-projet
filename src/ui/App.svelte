<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../i18n/i18n.svelte';
  import { DemoCalendar } from '../calendar/demo';
  import {
    consumeGoogleRedirect,
    GoogleCalendar,
    googleCalendarAvailable,
    googleClientId,
  } from '../calendar/google';
  import { app, routeFromHash } from './state/app.svelte';
  import DemoBanner from './components/DemoBanner.svelte';
  import BottomNav from './components/BottomNav.svelte';
  import TaskSheet from './components/TaskSheet.svelte';
  import Today from './pages/Today.svelte';
  import Tasks from './pages/Tasks.svelte';
  import Focus from './pages/Focus.svelte';
  import { pomodoro } from './state/pomodoro.svelte';
  import { taskSync } from './state/taskSync.svelte';
  import Settings from './pages/Settings.svelte';
  import MicConsentDialog from './components/MicConsentDialog.svelte';
  import { dictationSupported } from '../speech/dictation';

  // First-run introduction to dictation (real app only, so the demo opens straight on the day).
  let micIntro = $state(false);

  onMount(() => {
    void (async () => {
      // Back from Google's sign-in page? Take the token from the URL (and clean it) before routing.
      const signIn = googleCalendarAvailable()
        ? consumeGoogleRedirect()
        : { kind: 'none' as const };
      await app.init(window.location);
      await pomodoro.init();
      void taskSync.init();
      if (app.demo) await app.connectCalendar(new DemoCalendar(app.db));
      else if (signIn.kind === 'token')
        await app.connectCalendar(
          GoogleCalendar.withToken(googleClientId(), signIn.token, signIn.expiresInSec),
        );
      else if (signIn.kind === 'error') app.error = t(`calendar.error.${signIn.code}`);
      else await app.reconnectCalendarLink();
      if (app.demo || signIn.kind !== 'none') return;
      if (dictationSupported() && app.settings.mic === 'off' && !app.settings.micIntroSeen)
        micIntro = true;
    })();
    const onHash = () => (app.route = routeFromHash(window.location.hash));
    const onVisible = () => {
      if (app.ready && document.visibilityState === 'visible') void app.refreshDay();
    };
    window.addEventListener('hashchange', onHash);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('visibilitychange', onVisible);
    };
  });
</script>

{#if app.ready}
  {#if app.demo}<DemoBanner />{/if}
  <main class="page">
    {#if app.route === 'today'}
      <Today />
    {:else if app.route === 'tasks'}
      <Tasks />
    {:else if app.route === 'focus'}
      <Focus />
    {:else}
      <Settings />
    {/if}
  </main>
  <button
    class="fab"
    aria-label={t('tasks.add')}
    title={t('tasks.add')}
    onclick={() => (app.editing = 'new')}
  >
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
      <path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
    </svg>
  </button>
  <BottomNav />
  {#if app.editing}
    <TaskSheet taskId={app.editing === 'new' ? null : app.editing} />
  {/if}
  {#if micIntro}
    <MicConsentDialog intro onclose={() => (micIntro = false)} />
  {/if}
{:else}
  <p class="loading muted">{t('common.loading')}</p>
{/if}

<style>
  .page {
    max-width: 640px;
    margin: 0 auto;
    padding: 1rem 1rem calc(var(--nav-h) + 6rem);
  }

  .loading {
    text-align: center;
    margin-top: 30vh;
  }

  .fab {
    position: fixed;
    right: max(1rem, calc(50vw - 320px + 1rem));
    bottom: calc(var(--nav-h) + 1rem + env(safe-area-inset-bottom));
    width: 58px;
    height: 58px;
    border-radius: 50%;
    border: none;
    background: var(--accent);
    color: #241a05;
    display: grid;
    place-items: center;
    box-shadow: 0 6px 20px rgb(23 32 43 / 25%);
    z-index: 20;
  }
</style>
