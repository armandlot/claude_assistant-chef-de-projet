import { slotOptions } from '../domain/scheduling';
import { suggestTop } from '../domain/top';
import { formatHHMM } from '../domain/time';
import type { Interval, Language, Task, TaskType } from '../domain/types';
import { HANDOFF_FORMAT, HANDOFF_VERSION, type HandoffContext } from './handoff';
import { simulatedSuggestion } from './simulated';

/**
 * Demo only: a canned "LLM answer" built locally, so the copy-paste round trip can be tried without
 * any AI. The UI labels it as simulated.
 */
export function sampleHandoffAnswer(
  ctx: HandoffContext,
  tasks: readonly Task[],
  types: readonly TaskType[],
  language: Language,
): string {
  let free: Interval[] = [...ctx.free];
  const out = Object.entries(ctx.refs).map(([ref, id]) => {
    const task = tasks.find((t) => t.id === id);
    const s = simulatedSuggestion({
      title: task?.title ?? '',
      description: task?.description,
      types: [...types],
      language,
    });
    const duration = ctx.durations[id] ?? 30;
    const slot = task?.scheduled ? undefined : slotOptions(free, duration)[0];
    if (slot) {
      free = free.flatMap((f) =>
        slot.start >= f.start && slot.end <= f.end
          ? [
              { start: f.start, end: slot.start },
              { start: slot.end, end: f.end },
            ].filter((x) => x.end > x.start)
          : [f],
      );
    }
    return {
      id: ref,
      title: task?.reviewedAt ? task.title : s.title,
      typeId: task?.reviewedAt ? task.typeId : s.typeId,
      important: task?.important ?? s.important,
      urgent: task?.urgent ?? s.urgent,
      ...(ctx.free.length ? { start: slot ? formatHHMM(slot.start) : null } : {}),
      notes:
        language === 'fr'
          ? 'Exemple simulé : définir le résultat attendu avant de commencer.'
          : 'Simulated example: agree on what "done" means before starting.',
    };
  });
  const refOf = (id: string) => Object.keys(ctx.refs).find((r) => ctx.refs[r] === id);
  const top = suggestTop(
    Object.values(ctx.refs).flatMap((id) => tasks.find((t) => t.id === id) ?? []),
  ).map(refOf);
  const summary =
    language === 'fr'
      ? 'Exemple simulé : les tâches « À faire en premier » sont placées le plus tôt possible.'
      : 'Simulated example: "Do first" tasks go into the earliest free slots.';
  return (
    'Here is your plan.\n\n```json\n' +
    JSON.stringify(
      { format: HANDOFF_FORMAT, version: HANDOFF_VERSION, summary, top, tasks: out },
      null,
      2,
    ) +
    '\n```'
  );
}
