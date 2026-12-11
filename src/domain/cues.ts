import type { PlanState } from './progress';
import type { Phase } from './types';

/** Avisos que el temporizador emite; cómo se presentan (sonido, voz…) no es asunto del dominio. */
export type Cue =
  | { readonly type: 'phaseStart'; readonly phase: Phase }
  | { readonly type: 'countdownTick'; readonly secondsLeft: number }
  | { readonly type: 'finish' };

export const DEFAULT_COUNTDOWN_FROM = 3;

function secondsLeft(state: PlanState): number | null {
  return state.phaseRemainingMs === null ? null : Math.ceil(state.phaseRemainingMs / 1000);
}

function tickCue(previous: PlanState, next: PlanState, countdownFrom: number): Cue | null {
  const before = secondsLeft(previous);
  const after = secondsLeft(next);
  if (before === null || after === null || after >= before) {
    return null;
  }
  const isInWindow = after >= 1 && after <= countdownFrom;
  return isInWindow ? { type: 'countdownTick', secondsLeft: after } : null;
}

/**
 * Compara dos estados consecutivos y devuelve los avisos que corresponden.
 * Si entre ambos estados se cruzaron varias fases (p. ej. tras bloquear la pantalla)
 * solo se avisa de la fase actual.
 */
export function detectCues(
  previous: PlanState | null,
  next: PlanState,
  countdownFrom: number = DEFAULT_COUNTDOWN_FROM,
): readonly Cue[] {
  if (previous?.finished === true) {
    return [];
  }
  if (next.finished) {
    return [{ type: 'finish' }];
  }
  if (previous?.phaseIndex !== next.phaseIndex) {
    return [{ type: 'phaseStart', phase: next.phase }];
  }
  const tick = tickCue(previous, next, countdownFrom);
  return tick === null ? [] : [tick];
}
