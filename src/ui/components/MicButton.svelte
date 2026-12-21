<script lang="ts">
  import { onDestroy } from 'svelte';
  import { dictationSupported, startDictation } from '../../speech/dictation';
  import { t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';
  import MicConsentDialog from './MicConsentDialog.svelte';

  let { ontext }: { ontext: (text: string) => void } = $props();

  const supported = dictationSupported();
  let listening = $state(false);
  let consentOpen = $state(false);
  let error = $state<string | null>(null);
  let stop: (() => void) | null = null;

  function start() {
    error = null;
    listening = true;
    stop = startDictation(app.settings.language, {
      onText: ontext,
      onEnd: () => (listening = false),
      onError: (code) => {
        listening = false;
        if (code !== 'no-speech' && code !== 'aborted') error = code;
      },
    });
  }

  function onclick() {
    if (app.settings.mic !== 'on') {
      consentOpen = true;
      return;
    }
    if (listening) stop?.();
    else start();
  }

  onDestroy(() => stop?.());
</script>

{#if supported && app.settings.mic !== 'hidden'}
  <button
    type="button"
    class={['mic', { off: app.settings.mic !== 'on', listening }]}
    aria-pressed={listening}
    aria-label={listening ? t('mic.listening') : t('mic.label')}
    title={listening ? t('mic.listening') : t('mic.label')}
    {onclick}
  >
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" />
      <path
        d="M6 11a6 6 0 0012 0M12 17v4"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      />
    </svg>
  </button>
  {#if error}<small class="err" role="alert">{t('mic.error', { message: error })}</small>{/if}
{/if}

{#if consentOpen}
  <MicConsentDialog onclose={() => (consentOpen = false)} onenabled={start} />
{/if}

<style>
  .mic {
    flex: none;
    width: 42px;
    height: 42px;
    border-radius: 50%;
    border: 1px solid var(--line);
    background: #fff;
    color: var(--brand);
    display: grid;
    place-items: center;
    padding: 0;
  }

  .mic.off {
    color: var(--ink-3);
    background: #f1f0ec;
  }

  .mic.listening {
    color: #fff;
    background: var(--danger);
    border-color: var(--danger);
    animation: pulse 1.2s ease-in-out infinite;
  }

  @keyframes pulse {
    50% {
      box-shadow: 0 0 0 6px rgb(180 35 24 / 20%);
    }
  }

  .err {
    color: var(--danger);
  }
</style>
