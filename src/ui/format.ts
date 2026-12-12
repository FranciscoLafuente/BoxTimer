import { compilePlan } from '../domain/plan';
import { formatClock, formatSeconds } from '../domain/time';
import type { TimerConfig } from '../domain/types';
import type { Translate } from '../i18n';

/** Resumen de una línea de la configuración (p. ej. para las tarjetas de la pantalla de inicio). */
export function describeConfig(config: TimerConfig, t: Translate): string {
  switch (config.kind) {
    case 'intervals':
      return t('summary.intervals', {
        work: formatSeconds(config.workSec),
        rest: formatSeconds(config.restSec),
        rounds: config.rounds,
        sets: config.sets,
      });
    case 'custom':
      return t('summary.custom', {
        blocks: config.blocks.length,
        rounds: config.blocks.reduce((sum, block) => sum + block.rounds, 0),
      });
    case 'emom':
      return t('summary.emom', {
        interval: formatSeconds(config.intervalSec),
        rounds: config.rounds,
      });
    case 'amrap':
      return t('summary.amrap', { duration: formatSeconds(config.durationSec) });
    case 'fortime':
      return config.capSec > 0
        ? t('summary.fortime', { cap: formatSeconds(config.capSec) })
        : t('summary.fortimeOpen');
    case 'countdown':
      return t('summary.countdown', { duration: formatSeconds(config.durationSec) });
    case 'stopwatch':
      return t('summary.stopwatch');
  }
}

/** Duración total formateada, o null si el temporizador no tiene límite. */
export function totalDuration(config: TimerConfig): string | null {
  const { totalMs } = compilePlan(config);
  return totalMs === null ? null : formatClock(totalMs);
}
