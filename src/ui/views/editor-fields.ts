import type { TimerKind } from '../../domain/types';
import { BLOCK_RULES, FIELD_RULES } from '../../domain/validation';
import type { MessageKey, Translate } from '../../i18n';
import { countField, durationField } from '../components/fields';
import type { Field } from '../components/fields';

export interface FieldSpec {
  readonly key: string;
  readonly labelKey: MessageKey;
  readonly type: 'duration' | 'count';
  /** Aclaración que se muestra bajo el nombre del campo. */
  readonly hintKey?: MessageKey;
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
  custom: [duration('prepareSec', 'field.prepareSec')],
  emom: [
    duration('prepareSec', 'field.prepareSec'),
    duration('intervalSec', 'field.intervalSec'),
    count('rounds', 'field.emomRounds'),
  ],
  fortime: [
    duration('prepareSec', 'field.prepareSec'),
    { ...duration('capSec', 'field.capSec'), hintKey: 'field.capSecHint' },
  ],
  countdown: [duration('durationSec', 'field.durationSec')],
  stopwatch: [],
};

/** Campos de cada serie de los intervalos personalizados (límites en BLOCK_RULES). */
export const BLOCK_FIELDS: readonly FieldSpec[] = [
  count('rounds', 'field.rounds'),
  duration('workSec', 'field.workSec'),
  duration('restSec', 'field.restSec'),
  duration('blockRestSec', 'field.blockRestSec'),
];

export function blockRuleFor(key: string): { min: number; max: number } {
  const rules: Record<string, { min: number; max: number }> = BLOCK_RULES;
  const rule = rules[key];
  if (rule === undefined) {
    throw new Error(`Campo de serie sin regla de validación: ${key}`);
  }
  return rule;
}

export function ruleFor(kind: TimerKind, key: string): { min: number; max: number } {
  const rules: Record<string, { min: number; max: number }> = FIELD_RULES[kind];
  const rule = rules[key];
  if (rule === undefined) {
    throw new Error(`Campo sin regla de validación: ${kind}.${key}`);
  }
  return rule;
}

export interface SpecFieldRequest {
  readonly spec: FieldSpec;
  readonly id: string;
  readonly value: number;
  readonly rule: { min: number; max: number };
  readonly onChange: (value: number) => void;
}

/** Crea el control adecuado (duración o contador) para un campo del editor. */
export function specField(t: Translate, request: SpecFieldRequest): Field {
  const { spec, id, value, rule, onChange } = request;
  const base = {
    id,
    label: t(spec.labelKey),
    ...(spec.hintKey === undefined ? {} : { hint: t(spec.hintKey) }),
  };
  if (spec.type === 'duration') {
    return durationField({
      ...base,
      seconds: value,
      minSeconds: rule.min,
      maxSeconds: rule.max,
      translate: t,
      onChange,
    });
  }
  return countField({
    ...base,
    value,
    min: rule.min,
    max: rule.max,
    translate: t,
    onChange,
  });
}
