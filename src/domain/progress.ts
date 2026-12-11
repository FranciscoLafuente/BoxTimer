import type { Phase, Plan } from './types';

export interface PlanState {
  readonly phaseIndex: number;
  readonly phase: Phase;
  readonly phaseElapsedMs: number;
  /** Tiempo restante de la fase; null si no tiene duración. */
  readonly phaseRemainingMs: number | null;
  /** Lo que se muestra en el reloj: restante (cuenta atrás) o transcurrido (cronómetro). */
  readonly displayMs: number;
  readonly totalElapsedMs: number;
  readonly totalRemainingMs: number | null;
  /** true cuando el plan ha llegado a su fin natural. */
  readonly finished: boolean;
}

/** Índice de la última fase cuyo inicio es <= elapsedMs (búsqueda binaria). */
function findPhaseIndex(startsMs: readonly number[], elapsedMs: number): number {
  let low = 0;
  let high = startsMs.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if ((startsMs[middle] ?? 0) <= elapsedMs) {
      low = middle;
    } else {
      high = middle - 1;
    }
  }
  return low;
}

function clampToPlan(plan: Plan, elapsedMs: number): { elapsed: number; over: boolean } {
  const total = plan.totalMs;
  return total !== null && elapsedMs >= total
    ? { elapsed: total, over: true }
    : { elapsed: elapsedMs, over: false };
}

function remainingOf(phase: Phase, phaseElapsedMs: number): number | null {
  return phase.durationMs === null ? null : Math.max(0, phase.durationMs - phaseElapsedMs);
}

/** Calcula el estado del plan para un instante dado. Función pura y determinista. */
export function stateAt(plan: Plan, rawElapsedMs: number): PlanState {
  const { elapsed, over } = clampToPlan(plan, Math.max(0, rawElapsedMs));
  const phaseIndex = over ? plan.phases.length - 1 : findPhaseIndex(plan.startsMs, elapsed);
  const phase = plan.phases[phaseIndex];
  const phaseStart = plan.startsMs[phaseIndex];
  if (phase === undefined || phaseStart === undefined) {
    throw new RangeError('Plan inconsistente.');
  }
  const phaseElapsedMs = elapsed - phaseStart;
  const phaseRemainingMs = remainingOf(phase, phaseElapsedMs);
  return {
    phaseIndex,
    phase,
    phaseElapsedMs,
    phaseRemainingMs,
    displayMs: phase.direction === 'down' ? (phaseRemainingMs ?? 0) : phaseElapsedMs,
    totalElapsedMs: elapsed,
    totalRemainingMs: plan.totalMs === null ? null : plan.totalMs - elapsed,
    finished: over,
  };
}
