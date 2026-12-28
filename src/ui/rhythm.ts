import { workBlocks, workMinutes } from '../domain/rhythm';
import { t } from '../i18n/i18n.svelte';

/** "25 min + 5 min break", or "150 min in 2 blocks" for long tasks. */
export function formatRhythm(slotMin: number): string {
  const blocks = workBlocks(slotMin);
  return blocks.length === 1
    ? t('rhythm.single', { work: blocks[0]!.work, pause: blocks[0]!.pause })
    : t('rhythm.multi', { work: workMinutes(slotMin), n: blocks.length });
}
