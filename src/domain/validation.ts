import { compilePlan } from './plan';
import type {
  ConfigField,
  IntervalBlock,
  SavedTimer,
  TimerConfig,
  TimerDraft,
  TimerKind,
} from './types';
import { TIMER_KINDS } from './types';

/**
 * Validación de TODA entrada no confiable (formulario, almacenamiento local, enlaces
 * compartidos). Lista blanca de campos, tipos y rangos (OWASP ASVS V2 - validación).
 */

export interface IntRange {
  readonly min: number;
  readonly max: number;
}

export type IssueCode =
  | 'invalidShape'
  | 'invalidKind'
  | 'notInteger'
  | 'outOfRange'
  | 'invalidName'
  | 'invalidId'
  | 'invalidDate'
  | 'tooManyIntervals'
  | 'tooManyBlocks'
  | 'tooLong';

export interface ValidationIssue {
  readonly field: string;
  readonly code: IssueCode;
  readonly min?: number;
  readonly max?: number;
}

export type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

export const MAX_NAME_LENGTH = 60;
export const MAX_TOTAL_INTERVALS = 500;
export const MAX_TOTAL_MS = 24 * 60 * 60 * 1000;
export const MAX_BLOCKS = 20;
const ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/;

const range = (min: number, max: number): IntRange => ({ min, max });
const PREPARE = range(0, 599);
const LONG_SECONDS = range(0, 5999);

type FieldRules = { [K in TimerKind]: Record<ConfigField<K>, IntRange> };

/** Fuente única de verdad de los límites; la UI los reutiliza (DRY). */
export const FIELD_RULES: FieldRules = {
  intervals: {
    prepareSec: PREPARE,
    workSec: range(1, 5999),
    restSec: LONG_SECONDS,
    rounds: range(1, 99),
    sets: range(1, 99),
    setRestSec: LONG_SECONDS,
    cooldownSec: LONG_SECONDS,
  },
  custom: { prepareSec: PREPARE },
  emom: { prepareSec: PREPARE, intervalSec: range(10, 3599), rounds: range(1, 120) },
  fortime: { prepareSec: PREPARE, capSec: LONG_SECONDS },
  countdown: { durationSec: range(1, 5999) },
  stopwatch: {},
};

/** Límites de cada bloque de los intervalos personalizados. */
export const BLOCK_RULES: Record<keyof IntervalBlock, IntRange> = {
  rounds: range(1, 99),
  workSec: range(1, 5999),
  restSec: LONG_SECONDS,
  blockRestSec: LONG_SECONDS,
};

const fail = (...issues: ValidationIssue[]): Result<never> => ({ ok: false, issues });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTimerKind(value: unknown): value is TimerKind {
  return typeof value === 'string' && (TIMER_KINDS as readonly string[]).includes(value);
}

/** Lee solo propiedades propias, nunca las heredadas del prototipo. */
function ownValue(source: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(source, key) ? source[key] : undefined;
}

function checkInteger(field: string, value: unknown, rule: IntRange): ValidationIssue | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return { field, code: 'notInteger' };
  }
  if (value < rule.min || value > rule.max) {
    return { field, code: 'outOfRange', min: rule.min, max: rule.max };
  }
  return null;
}

function intervalCount(config: TimerConfig): { field: string; count: number } | null {
  if (config.kind === 'custom') {
    return { field: 'blocks', count: config.blocks.reduce((sum, block) => sum + block.rounds, 0) };
  }
  if ('rounds' in config) {
    return { field: 'rounds', count: config.rounds * ('sets' in config ? config.sets : 1) };
  }
  return null;
}

function checkTotals(config: TimerConfig): ValidationIssue | null {
  const intervals = intervalCount(config);
  if (intervals !== null && intervals.count > MAX_TOTAL_INTERVALS) {
    return { field: intervals.field, code: 'tooManyIntervals', max: MAX_TOTAL_INTERVALS };
  }
  const { totalMs } = compilePlan(config);
  if (totalMs !== null && totalMs > MAX_TOTAL_MS) {
    return { field: 'config', code: 'tooLong' };
  }
  return null;
}

function parseIntegers(
  source: Record<string, unknown>,
  rules: Readonly<Record<string, IntRange>>,
  prefix: string,
  issues: ValidationIssue[],
): Record<string, number> {
  const values: Record<string, number> = {};
  for (const [field, rule] of Object.entries<IntRange>(rules)) {
    const value = ownValue(source, field);
    const issue = checkInteger(`${prefix}${field}`, value, rule);
    if (issue === null) {
      values[field] = value as number;
    } else {
      issues.push(issue);
    }
  }
  return values;
}

/** Bloques de los intervalos personalizados; errores con campo "blocks.<i>.<campo>". */
function parseBlocks(input: unknown, issues: ValidationIssue[]): IntervalBlock[] {
  if (!Array.isArray(input) || input.length === 0) {
    issues.push({ field: 'blocks', code: 'invalidShape' });
    return [];
  }
  if (input.length > MAX_BLOCKS) {
    issues.push({ field: 'blocks', code: 'tooManyBlocks', max: MAX_BLOCKS });
    return [];
  }
  return input.map((raw: unknown, index) => {
    if (!isRecord(raw)) {
      issues.push({ field: `blocks.${index}`, code: 'invalidShape' });
      return {} as IntervalBlock;
    }
    return parseIntegers(raw, BLOCK_RULES, `blocks.${index}.`, issues) as unknown as IntervalBlock;
  });
}

/**
 * El tipo AMRAP se eliminó por ser idéntico a For Time con límite: los temporizadores guardados
 * o compartidos con ese tipo se leen como For Time con el mismo tiempo como límite.
 */
function migrateLegacy(input: Record<string, unknown>): Record<string, unknown> {
  if (ownValue(input, 'kind') !== 'amrap') {
    return input;
  }
  return {
    kind: 'fortime',
    prepareSec: ownValue(input, 'prepareSec'),
    capSec: ownValue(input, 'durationSec'),
  };
}

export function parseTimerConfig(raw: unknown): Result<TimerConfig> {
  if (!isRecord(raw)) {
    return fail({ field: 'config', code: 'invalidShape' });
  }
  const input = migrateLegacy(raw);
  const kind = ownValue(input, 'kind');
  if (!isTimerKind(kind)) {
    return fail({ field: 'kind', code: 'invalidKind' });
  }
  const issues: ValidationIssue[] = [];
  const values: Record<string, unknown> = parseIntegers(input, FIELD_RULES[kind], '', issues);
  if (kind === 'custom') {
    values['blocks'] = parseBlocks(ownValue(input, 'blocks'), issues);
  }
  if (issues.length > 0) {
    return { ok: false, issues };
  }
  const config = { kind, ...values } as unknown as TimerConfig;
  const totalsIssue = checkTotals(config);
  return totalsIssue === null ? { ok: true, value: config } : fail(totalsIssue);
}

/** Elimina caracteres de control y de formato (p. ej. marcas bidireccionales) y normaliza. */
export function sanitizeName(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, MAX_NAME_LENGTH)
    .trim();
}

function parseName(input: Record<string, unknown>): Result<string> {
  const raw = ownValue(input, 'name');
  const name = typeof raw === 'string' ? sanitizeName(raw) : '';
  return name.length === 0
    ? fail({ field: 'name', code: 'invalidName' })
    : { ok: true, value: name };
}

export function parseTimerDraft(input: unknown): Result<TimerDraft> {
  if (!isRecord(input)) {
    return fail({ field: 'draft', code: 'invalidShape' });
  }
  const name = parseName(input);
  const config = parseTimerConfig(ownValue(input, 'config'));
  if (name.ok && config.ok) {
    return { ok: true, value: { name: name.value, config: config.value } };
  }
  const issues = [...(name.ok ? [] : name.issues), ...(config.ok ? [] : config.issues)];
  return { ok: false, issues };
}

export function parseSavedTimer(input: unknown): Result<SavedTimer> {
  if (!isRecord(input)) {
    return fail({ field: 'timer', code: 'invalidShape' });
  }
  const draft = parseTimerDraft(input);
  const id = ownValue(input, 'id');
  const updatedAt = ownValue(input, 'updatedAt');
  const issues: ValidationIssue[] = draft.ok ? [] : [...draft.issues];
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
    issues.push({ field: 'id', code: 'invalidId' });
  }
  if (typeof updatedAt !== 'number' || !Number.isSafeInteger(updatedAt) || updatedAt < 0) {
    issues.push({ field: 'updatedAt', code: 'invalidDate' });
  }
  if (!draft.ok || issues.length > 0) {
    return { ok: false, issues };
  }
  return {
    ok: true,
    value: { id: id as string, updatedAt: updatedAt as number, ...draft.value },
  };
}
