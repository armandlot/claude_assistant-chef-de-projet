<script lang="ts">
  import { t } from '../../i18n/i18n.svelte';
  import { app, type Route } from '../state/app.svelte';

  import { pomodoro } from '../state/pomodoro.svelte';

  const items: { route: Route; key: `nav.${Route}`; icon: string }[] = [
    { route: 'today', key: 'nav.today', icon: 'M4 6h16M4 12h10M4 18h7' },
    { route: 'tasks', key: 'nav.tasks', icon: 'M5 7l2 2 4-4M5 15l2 2 4-4M14 7h6M14 15h6' },
    {
      route: 'focus',
      key: 'nav.focus',
      icon: 'M12 21a8 8 0 100-16 8 8 0 000 16zM12 9v4l2.5 2M9 2h6',
    },
    {
      route: 'settings',
      key: 'nav.settings',
      icon: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12h2M3 12h2M12 3v2M12 19v2M17 7l1.4-1.4M5.6 18.4L7 17M17 17l1.4 1.4M5.6 5.6L7 7',
    },
  ];
</script>

<nav aria-label="Main">
  {#each items as item (item.route)}
    <a
      href={`#/${item.route}`}
      aria-current={app.route === item.route ? 'page' : undefined}
      onclick={(e) => {
        e.preventDefault();
        app.navigate(item.route);
      }}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path
          d={item.icon}
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      <span>
        {item.route === 'focus' && pomodoro.running ? pomodoro.clock : t(item.key)}
      </span>
    </a>
  {/each}
</nav>

<style>
  nav {
    position: fixed;
    inset: auto 0 0 0;
    height: calc(var(--nav-h) + env(safe-area-inset-bottom));
    padding-bottom: env(safe-area-inset-bottom);
    display: flex;
    justify-content: center;
    background: rgb(255 255 255 / 94%);
    backdrop-filter: blur(8px);
    border-top: 1px solid var(--line);
    z-index: 25;
  }

  a {
    flex: 0 1 140px;
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 2px;
    text-decoration: none;
    color: var(--ink-3);
    font-size: 0.75rem;
    font-weight: 600;
  }

  a[aria-current='page'] {
    color: var(--brand);
  }
</style>
