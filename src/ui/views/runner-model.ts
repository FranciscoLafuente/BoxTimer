import type { PlanState } from '../../domain/progress';
import type { Phase, Plan } from '../../domain/types';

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

/** Series y rondas que quedan; null = ese contador no existe en este temporizador. */
export interface Counters {
  readonly sets: number | null;
  readonly rounds: number | null;
}

/**
 * Cuántas series y rondas quedan, contando la que está en marcha. Al acabar una ronda (su descanso)
 * ya no cuenta, y al acabar una serie (descanso entre series) tampoco. Las rondas son las de la
 * serie actual. Antes de empezar se ve el total; al terminar, cero. Las series solo existen si hay
 * más de una.
 */
export function counters(plan: Plan, state: PlanState, finished: boolean): Counters {
  const firstIndex = plan.phases.findIndex((phase) => phase.round > 0);
  const first = plan.phases[firstIndex];
  if (first === undefined) {
    return { sets: null, rounds: null };
  }
  const hasSets = first.totalSets > 1;
  const none = (value: number): Counters => ({ sets: hasSets ? value : null, rounds: value });
  if (finished) {
    return none(0);
  }
  const { phase } = state;
  if (phase.round === 0) {
    // Preparación (antes de la primera ronda) o enfriamiento (después de la última).
    return state.phaseIndex < firstIndex
      ? { sets: hasSets ? first.totalSets : null, rounds: first.totalRounds }
      : none(0);
  }
  const roundDone = phase.kind === 'rest' || phase.kind === 'setRest';
  return {
    sets: hasSets ? phase.totalSets - phase.set + (phase.kind === 'setRest' ? 0 : 1) : null,
    rounds: phase.totalRounds - phase.round + (roundDone ? 0 : 1),
  };
}

/** Categoría de tamaño del reloj según el número de caracteres ("0:20", "10:00", "1:00:00"). */
export function clockSize(text: string): 'short' | 'medium' | 'long' {
  if (text.length <= 4) {
    return 'short';
  }
  return text.length === 5 ? 'medium' : 'long';
}
