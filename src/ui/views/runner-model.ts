import type { Phase, Plan } from '../../domain/types';
import type { Translate } from '../../i18n';

/** Instante (ms) en que empieza el bloque principal; las vueltas se miden desde ahí. */
export function mainBlockStart(plan: Plan): number {
  return plan.startsMs[plan.phases.length - 1] ?? 0;
}

export function lapTimes(marks: readonly number[], origin: number): number[] {
  return marks.map((mark, index) => Math.max(0, mark - Math.max(origin, marks[index - 1] ?? 0)));
}

export function phaseProgress(phase: Phase, elapsedMs: number): number {
  return phase.durationMs === null || phase.durationMs === 0
    ? 0
    : Math.min(1, elapsedMs / phase.durationMs);
}

export interface LapEntry {
  /** Número de vuelta (1..n). */
  readonly n: number;
  readonly ms: number;
}

/** Últimas `limit` vueltas, la más reciente primero. */
export function lapEntries(marks: readonly number[], origin: number, limit: number): LapEntry[] {
  const laps = lapTimes(marks, origin).map((ms, index) => ({ n: index + 1, ms }));
  return laps.slice(Math.max(0, laps.length - limit)).reverse();
}

/** "Ronda 2 de 8 · Serie 1 de 3"; cadena vacía si la fase no pertenece a ninguna ronda. */
export function metaText(phase: Phase, t: Translate): string {
  if (phase.round === 0) {
    return '';
  }
  const parts = [t('run.round', { round: phase.round, total: phase.totalRounds })];
  if (phase.totalSets > 1) {
    parts.push(t('run.set', { set: phase.set, total: phase.totalSets }));
  }
  return parts.join(' · ');
}

/** Categoría de tamaño del reloj según el número de caracteres ("0:20", "10:00", "1:00:00"). */
export function clockSize(text: string): 'short' | 'medium' | 'long' {
  if (text.length <= 4) {
    return 'short';
  }
  return text.length === 5 ? 'medium' : 'long';
}
