<script lang="ts">
  import { slotLength } from '../../domain/rhythm';
  import { formatRhythm } from '../rhythm';
  import { DEFAULT_TASK_TYPES } from '../../domain/defaults';
  import type { Language, Weekday } from '../../domain/types';
  import { TASK_CONNECTORS } from '../../connectors/tasks/registry';
  import type { ConnectorInfo } from '../../connectors/tasks/connector';
  import { taskSync } from '../state/taskSync.svelte';
  import GoogleTasksSheet from '../components/GoogleTasksSheet.svelte';
  import SyncStatus from '../components/SyncStatus.svelte';
  import { createGoogleCalendar, googleCalendarAvailable } from '../../calendar/google';
  import { exportData, importData, ImportError, parseExport } from '../../storage/exchange';
  import { newId } from '../../storage/repo';
  import { t } from '../../i18n/i18n.svelte';
  import { app } from '../state/app.svelte';
  import TimeInput from '../components/TimeInput.svelte';
  import CalendarLinkSheet from '../components/CalendarLinkSheet.svelte';
  import { applyUpdate, checkForUpdate, CURRENT_BUILD, type UpdateCheck } from '../version';
  import { AppsScriptCalendar, connectionCode } from '../../calendar/appsScript';
  import { AI_PROVIDERS, AI_PROVIDER_LIST } from '../../ai/providers';
  import type { AiProviderId } from '../../domain/types';
  import { dictationSupported } from '../../speech/dictation';

  const s = app.settings;
  const WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
  let notice = $state<string | null>(null);

  const save = () => app.persistSettings();
  const saveTypes = () => app.updateTaskTypes(app.taskTypes);

  function flash(message: string) {
    notice = message;
    setTimeout(() => (notice = null), 2500);
  }

  function toggleDay(rangeIndex: number, day: Weekday) {
    const r = app.settings.protectedRanges[rangeIndex];
    if (!r) return;
    r.weekdays = r.weekdays.includes(day)
      ? r.weekdays.filter((d) => d !== day)
      : [...r.weekdays, day];
    void save();
  }

  function addRange() {
    app.settings.protectedRanges.push({
      id: newId(),
      label: '',
      start: 12 * 60,
      end: 13 * 60,
      weekdays: [1, 2, 3, 4, 5],
    });
    void save();
  }

  function addType() {
    app.taskTypes.push({ id: newId(), name: '', durationMin: app.settings.defaultDurationMin });
    void saveTypes();
  }

  async function exportJson() {
    const data = await exportData(app.db);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `po-pocket-${app.today}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function importJson(e: Event & { currentTarget: HTMLInputElement }) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    try {
      const parsed = parseExport(await file.text());
      if (!confirm(t('settings.importConfirm'))) return;
      await importData(app.db, parsed);
      await app.reload();
      flash(t('settings.importDone'));
    } catch (err) {
      flash(
        t('settings.importError', {
          reason: err instanceof ImportError ? err.message : String(err),
        }),
      );
    }
  }

  async function deleteAll() {
    if (confirm(t('settings.deleteConfirm'))) await app.wipeAll();
  }

  // ---- AI (bring your own key) ----
  let aiProvider = $state<AiProviderId>(app.settings.ai?.provider ?? 'openai');
  let aiKey = $state(app.settings.ai?.apiKey ?? '');
  let aiModel = $state(app.settings.ai?.model ?? '');
  const providerInfo = $derived(AI_PROVIDERS[aiProvider]);

  function saveAi() {
    if (!aiKey.trim()) {
      const { ai: _ai, ...rest } = $state.snapshot(app.settings);
      app.settings = rest;
      void app.persistSettings();
      return;
    }
    void app.updateSettings({
      ai: { provider: aiProvider, apiKey: aiKey.trim(), model: aiModel.trim() || undefined },
    });
  }

  function removeKey() {
    aiKey = '';
    saveAi();
  }

  let linkOpen = $state(false);
  let tasksOpen = $state(false);
  const available = (c: ConnectorInfo) =>
    c.status === 'available' && (c.id === 'internal' || !app.demo);
  let update = $state<UpdateCheck | null>(null);
  let checking = $state(false);

  const builtOn = new Date(CURRENT_BUILD.builtAt).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  async function checkUpdate() {
    checking = true;
    update = await checkForUpdate();
    checking = false;
  }
  let codeCopied = $state(false);

  async function copyConnectionCode() {
    const link = app.settings.calendarLink;
    if (!link?.url) return;
    await navigator.clipboard.writeText(connectionCode({ url: link.url, key: link.key }));
    codeCopied = true;
    setTimeout(() => (codeCopied = false), 4000);
  }

  async function resetLinkKey() {
    app.disconnectCalendar();
    await app.updateSettings({ calendarLink: undefined });
    linkOpen = true;
  }

  async function connectGoogle() {
    const provider = createGoogleCalendar();
    if (provider) await app.connectCalendar(provider);
  }
</script>

<header class="head"><h1>{t('settings.title')}</h1></header>

{#if notice}<p class="notice" role="status">{notice}</p>{/if}

<section class="card sec">
  <h2>{t('settings.language')}</h2>
  <div class="chips">
    {#each [['en', 'English'], ['fr', 'Français']] as [code, name] (code)}
      <button
        class="chip"
        aria-pressed={s.language === code}
        onclick={() => app.updateSettings({ language: code as Language })}
      >
        {name}
      </button>
    {/each}
  </div>
</section>

<section class="card sec">
  <h2>{t('settings.planning')}</h2>
  <label class="row">
    <span>{t('settings.defaultDuration')}</span>
    <span class="num">
      <input
        class="input"
        type="number"
        min="30"
        max="480"
        step="30"
        bind:value={app.settings.defaultDurationMin}
        onchange={() => {
          app.settings.defaultDurationMin = slotLength(app.settings.defaultDurationMin);
          void save();
        }}
      /> min
    </span>
  </label>
  <label class="row">
    <span>{t('settings.buffer')}</span>
    <span class="num">
      <input
        class="input"
        type="number"
        min="0"
        max="60"
        step="5"
        bind:value={app.settings.bufferAfterMeetingMin}
        onchange={save}
      /> min
    </span>
  </label>
  <div class="row">
    <span>{t('settings.workHours')}</span>
    <span class="num">
      <TimeInput
        label={t('settings.from')}
        value={s.workStart}
        onchange={(m) => app.updateSettings({ workStart: m })}
      />
      –
      <TimeInput
        label={t('settings.to')}
        value={s.workEnd}
        onchange={(m) => app.updateSettings({ workEnd: m })}
      />
    </span>
  </div>
</section>

<section class="card sec">
  <h2>{t('settings.protected')}</h2>
  <p class="faint">{t('settings.protectedHint')}</p>
  {#each app.settings.protectedRanges as range, i (range.id)}
    <div class="sub">
      <div class="line">
        <input
          class="input"
          placeholder={t('settings.protectedLabel')}
          aria-label={t('settings.protectedLabel')}
          bind:value={range.label}
          onchange={save}
        />
        <button
          class="btn small ghost"
          onclick={() => {
            app.settings.protectedRanges.splice(i, 1);
            save();
          }}
          aria-label={t('common.remove')}
        >
          ✕
        </button>
      </div>
      <div class="line">
        <TimeInput
          label={t('settings.from')}
          value={range.start}
          onchange={(m) => {
            range.start = m;
            save();
          }}
        />
        –
        <TimeInput
          label={t('settings.to')}
          value={range.end}
          onchange={(m) => {
            range.end = m;
            save();
          }}
        />
      </div>
      <div class="chips days">
        {#each WEEKDAYS as d (d)}
          <button
            class="chip day"
            aria-pressed={range.weekdays.includes(d)}
            onclick={() => toggleDay(i, d)}
          >
            {t(`weekday.short.${d}`)}
          </button>
        {/each}
      </div>
    </div>
  {/each}
  <button class="btn small" onclick={addRange}>+ {t('settings.addProtected')}</button>
</section>

<section class="card sec">
  <h2>{t('settings.types')}</h2>
  <p class="faint">{t('settings.typesHint')}</p>
  {#each app.taskTypes as type, i (type.id)}
    <div class="line">
      <input
        class="input"
        aria-label={t('settings.typeName')}
        bind:value={type.name}
        onchange={saveTypes}
      />
      <span class="num">
        <input
          class="input"
          type="number"
          min="30"
          max="480"
          step="30"
          aria-label="min"
          bind:value={type.durationMin}
          onchange={saveTypes}
        /> min
      </span>
      <button
        class="btn small ghost"
        disabled={app.taskTypes.length <= 1}
        onclick={() => {
          app.taskTypes.splice(i, 1);
          saveTypes();
        }}
        aria-label={t('common.remove')}
      >
        ✕
      </button>
    </div>
    <p class="faint">{formatRhythm(type.durationMin)}</p>
  {/each}
  <div class="line">
    <button class="btn small" onclick={addType}>+ {t('settings.addType')}</button>
    <button
      class="btn small ghost"
      onclick={() => app.updateTaskTypes(structuredClone(DEFAULT_TASK_TYPES))}
    >
      {t('settings.resetTypes')}
    </button>
  </div>
</section>

<section class="card sec">
  <h2>{t('settings.legend')}</h2>
  <p class="faint">{t('settings.legendHint')}</p>
  {#each app.settings.legend as entry, i (i)}
    <div class="line">
      <input
        class="input code"
        maxlength="12"
        aria-label={t('settings.code')}
        placeholder={t('settings.code')}
        bind:value={entry.code}
        onchange={save}
      />
      <input
        class="input"
        aria-label={t('settings.meaning')}
        placeholder={t('settings.meaning')}
        bind:value={entry.meaning}
        onchange={save}
      />
      <button
        class="btn small ghost"
        onclick={() => {
          app.settings.legend.splice(i, 1);
          save();
        }}
        aria-label={t('common.remove')}
      >
        ✕
      </button>
    </div>
  {/each}
  <button
    class="btn small"
    onclick={() => {
      app.settings.legend.push({ code: `P${app.settings.legend.length + 1}`, meaning: '' });
      save();
    }}
  >
    + {t('settings.addCode')}
  </button>
</section>

<section class="card sec">
  <h2>{t('settings.calendar')}</h2>
  <p class="faint">{t('settings.calendarHint')}</p>
  {#if app.calendarConnected && app.calendar}
    <p>
      {t('today.connectedTo', {
        name: app.calendar.simulated ? t('demo.simulatedCalendar') : app.calendar.label,
      })}
    </p>
    {#if app.calendar instanceof AppsScriptCalendar}
      <p class="faint">{t('link.connected')}</p>
      <button class="btn small" onclick={copyConnectionCode}>⧉ {t('link.copyCode')}</button>
      {#if codeCopied}<p class="faint" role="status">{t('link.codeCopied')}</p>{/if}
    {/if}
    <button class="btn small" onclick={() => app.disconnectCalendar()}>
      {t('today.disconnect')}
    </button>
  {:else if !app.demo}
    <button class="btn small primary" onclick={() => (linkOpen = true)}>{t('link.button')}</button>
    {#if app.settings.calendarLink}
      <button class="btn small ghost" onclick={resetLinkKey}>{t('link.reset')}</button>
    {/if}
    {#if googleCalendarAvailable()}
      <button class="btn small" onclick={connectGoogle}>{t('settings.connect')}</button>
    {/if}
  {/if}
</section>

{#if linkOpen}<CalendarLinkSheet onclose={() => (linkOpen = false)} />{/if}

<section class="card sec">
  <h2>{t('settings.connectors')}</h2>
  <p class="faint">{t('settings.connectorsHint')}</p>
  <!-- Redrawn when the setup sheet closes, so a cancelled choice shows the real one again. -->
  {#key tasksOpen}
    <div class="connectors" role="radiogroup" aria-label={t('settings.connectors')}>
      {#each TASK_CONNECTORS as c (c.id)}
        {@render connector(c)}
      {/each}
    </div>
  {/key}
  {#if app.demo}<p class="faint">{t('gtasks.notInDemo')}</p>{/if}
  <SyncStatus />
</section>

{#if tasksOpen}<GoogleTasksSheet onclose={() => (tasksOpen = false)} />{/if}

{#snippet connector(c: ConnectorInfo)}
  <label class={['connector', { soon: !available(c) }]}>
    <input
      type="radio"
      name="connector"
      value={c.id}
      checked={s.taskConnector === c.id}
      disabled={!available(c)}
      onchange={() => {
        if (c.id === 'google-tasks') tasksOpen = true;
        else void taskSync.disable();
      }}
    />
    <span>{c.id === 'internal' ? t('settings.connector.internal') : c.name}</span>
    {#if c.status !== 'available'}<em class="soon-tag">{t('common.comingSoon')}</em>{/if}
  </label>
{/snippet}

<section class="card sec" id="ai">
  <h2>{t('settings.ai')}</h2>
  <p class="faint">{t('settings.aiHint')}</p>
  <label class="field">
    <span>{t('settings.aiProvider')}</span>
    <select class="input" bind:value={aiProvider} onchange={saveAi}>
      {#each AI_PROVIDER_LIST as p (p.id)}<option value={p.id}>{p.label}</option>{/each}
    </select>
  </label>
  <label class="field">
    <span>{t('settings.aiKey')}</span>
    <input
      class="input"
      type="password"
      autocomplete="off"
      spellcheck="false"
      placeholder={t('settings.aiKeyPlaceholder')}
      bind:value={aiKey}
      onchange={saveAi}
    />
  </label>
  <label class="field">
    <span>{t('settings.aiModel')}</span>
    <input
      class="input"
      placeholder={providerInfo.defaultModel}
      bind:value={aiModel}
      onchange={saveAi}
    />
  </label>
  <p class="warn">⚠️ {t('settings.aiWarning', { provider: providerInfo.label })}</p>
  {#if providerInfo.browserNote}
    <p class="faint">
      {t('settings.aiBrowserNote', { note: providerInfo.browserNote[s.language] })}
    </p>
  {/if}
  <details>
    <summary>{t('settings.aiHowTo')}</summary>
    <ol class="steps">
      {#each providerInfo.keySteps[s.language] as step, i (i)}<li>{step}</li>{/each}
    </ol>
    <a href={providerInfo.keyUrl} target="_blank" rel="noopener noreferrer">
      {providerInfo.keyUrl.replace('https://', '')} ↗
    </a>
  </details>
  {#if app.settings.ai?.apiKey}
    <button class="btn small danger" onclick={removeKey}>{t('settings.aiRemoveKey')}</button>
  {/if}
</section>

<section class="card sec">
  <h2>{t('settings.mic')}</h2>
  {#if !dictationSupported()}
    <p class="faint">{t('mic.unsupported')}</p>
  {:else}
    <p>{t(`settings.micState.${s.mic}`)}</p>
    <p class="faint">{t('mic.consent.body')}</p>
    <div class="line wrap">
      {#if s.mic === 'on'}
        <button class="btn small" onclick={() => app.updateSettings({ mic: 'off' })}>
          {t('settings.micDisable')}
        </button>
      {:else if s.mic === 'hidden'}
        <button class="btn small" onclick={() => app.updateSettings({ mic: 'off' })}>
          {t('settings.micShow')}
        </button>
      {:else}
        <button
          class="btn small primary"
          onclick={() => app.updateSettings({ mic: 'on', micIntroSeen: true })}
        >
          {t('settings.micEnable')}
        </button>
      {/if}
    </div>
  {/if}
</section>

<section class="card sec">
  <h2>{t('settings.data')}</h2>
  <p class="faint">{t('settings.dataHint')}</p>
  <div class="line wrap">
    <button class="btn small" onclick={exportJson}>{t('settings.export')}</button>
    <label class="btn small">
      {t('settings.import')}
      <input class="sr-only" type="file" accept="application/json,.json" onchange={importJson} />
    </label>
    <button class="btn small danger" onclick={deleteAll}>{t('settings.deleteAll')}</button>
  </div>
  <p class="faint">{t('settings.exportNote')}</p>
</section>

<section class="card sec">
  <h2>{t('settings.about')}</h2>
  <p>
    <strong>PO Pocket {CURRENT_BUILD.version}</strong>
    <span class="faint">
      · {t('settings.build')} <code>{CURRENT_BUILD.commit}</code> · {builtOn}
    </span>
  </p>
  <div class="line wrap">
    <button class="btn small" onclick={checkUpdate} disabled={checking}>
      {checking ? t('settings.checking') : t('settings.checkUpdate')}
    </button>
    {#if update?.kind === 'available'}
      <button class="btn small primary" onclick={applyUpdate}>{t('settings.updateNow')}</button>
    {/if}
  </div>
  {#if update}
    <p class="faint" role="status">
      {#if update.kind === 'up-to-date'}✓ {t('settings.upToDate')}
      {:else if update.kind === 'available'}{t('settings.updateAvailable', {
          version: update.latest.version,
          commit: update.latest.commit,
        })}
      {:else}{t('settings.updateOffline')}{/if}
    </p>
  {/if}
  <p class="faint">
    <a href="https://github.com/armandlot/claude_assistant-chef-de-projet">GitHub</a>
  </p>
</section>

<style>
  .head {
    margin: 0.5rem 0 1rem;
  }

  .sec {
    padding: 1rem;
    margin-bottom: 1rem;
    display: grid;
    gap: 0.6rem;
  }

  .sec p {
    margin: 0;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .num {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    white-space: nowrap;
  }

  .num input[type='number'] {
    width: 5rem;
  }

  .line {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .line.wrap {
    flex-wrap: wrap;
  }

  .sub {
    display: grid;
    gap: 0.5rem;
    padding: 0.75rem;
    border: 1px solid var(--line);
    border-radius: 12px;
  }

  .days {
    gap: 0.3rem;
  }

  .day {
    min-width: 2.4rem;
    padding: 0.3rem 0.4rem;
  }

  .code {
    width: 5.5rem;
    flex: none;
  }

  .connectors {
    display: grid;
    gap: 0.4rem;
  }

  .connector {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .connector.soon {
    color: var(--ink-3);
  }

  .soon-tag {
    font-style: normal;
    font-size: 0.72rem;
    font-weight: 700;
    background: #eceae3;
    padding: 0.1rem 0.45rem;
    border-radius: 6px;
  }

  .notice {
    position: sticky;
    top: 0.5rem;
    z-index: 5;
    background: var(--brand);
    color: #fff;
    padding: 0.5rem 0.9rem;
    border-radius: 10px;
  }

  .warn {
    font-size: 0.85rem;
    background: #fff6e5;
    border: 1px solid #f1d9a8;
    border-radius: 10px;
    padding: 0.5rem 0.7rem;
  }

  details summary {
    cursor: pointer;
    font-weight: 600;
    color: var(--brand-2);
  }

  .steps {
    margin: 0.5rem 0;
    padding-left: 1.3rem;
    font-size: 0.9rem;
  }
</style>
