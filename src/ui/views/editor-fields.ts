import type { TimerKind } from '../../domain/types';
import { FIELD_RULES } from '../../domain/validation';
import type { MessageKey } from '../../i18n';

export interface FieldSpec {
  readonly key: string;
  readonly labelKey: MessageKey;
  readonly type: 'duration' | 'count';
}

const duration = (key: string, labelKey: MessageKey): FieldSpec => ({
  key,
  labelKey,
  type: 'duration',
});
const count = (key: string, labelKey: MessageKey): FieldSpec => ({ key, labelKey, type: 'count' });

/**
 * Qué campos muestra el editor para cada tipo y cómo. Los límites NO se repiten aquí:
 * se leen de FIELD_RULES (única fuente de verdad). Un test comprueba que cada campo
 * del editor tiene regla. Los campos ocultos (enfriamiento) mantienen su valor guardado.
 */
export const EDITOR_FIELDS: Record<TimerKind, readonly FieldSpec[]> = {
  intervals: [
    duration('prepareSec', 'field.prepareSec'),
    duration('workSec', 'field.workSec'),
    duration('restSec', 'field.restSec'),
    count('rounds', 'field.rounds'),
    count('sets', 'field.sets'),
    duration('setRestSec', 'field.setRestSec'),
  ],
  emom: [
    duration('prepareSec', 'field.prepareSec'),
    duration('intervalSec', 'field.intervalSec'),
    count('rounds', 'field.emomRounds'),
  ],
  amrap: [duration('prepareSec', 'field.prepareSec'), duration('durationSec', 'field.durationSec')],
  fortime: [duration('prepareSec', 'field.prepareSec'), duration('capSec', 'field.capSec')],
  countdown: [duration('durationSec', 'field.durationSec')],
  stopwatch: [],
};

export function ruleFor(kind: TimerKind, key: string): { min: number; max: number } {
  const rules: Record<string, { min: number; max: number }> = FIELD_RULES[kind];
  const rule = rules[key];
  if (rule === undefined) {
    throw new Error(`Campo sin regla de validación: ${kind}.${key}`);
  }
  return rule;
}
