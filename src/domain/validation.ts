import { compilePlan } from './plan';
import type { ConfigField, SavedTimer, TimerConfig, TimerDraft, TimerKind } from './types';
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
  emom: { prepareSec: PREPARE, intervalSec: range(10, 3599), rounds: range(1, 120) },
  amrap: { prepareSec: PREPARE, durationSec: range(1, 5999) },
  fortime: { prepareSec: PREPARE, capSec: LONG_SECONDS },
  countdown: { durationSec: range(1, 5999) },
  stopwatch: {},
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

function checkTotals(config: TimerConfig): ValidationIssue | null {
  if ('rounds' in config) {
    const sets = 'sets' in config ? config.sets : 1;
    if (config.rounds * sets > MAX_TOTAL_INTERVALS) {
      return { field: 'rounds', code: 'tooManyIntervals', max: MAX_TOTAL_INTERVALS };
    }
  }
  const { totalMs } = compilePlan(config);
  if (totalMs !== null && totalMs > MAX_TOTAL_MS) {
    return { field: 'config', code: 'tooLong' };
  }
  return null;
}

export function parseTimerConfig(input: unknown): Result<TimerConfig> {
  if (!isRecord(input)) {
    return fail({ field: 'config', code: 'invalidShape' });
  }
  const kind = ownValue(input, 'kind');
  if (!isTimerKind(kind)) {
    return fail({ field: 'kind', code: 'invalidKind' });
  }
  const values: Record<string, number> = {};
  const issues: ValidationIssue[] = [];
  for (const [field, rule] of Object.entries<IntRange>(FIELD_RULES[kind])) {
    const value = ownValue(input, field);
    const issue = checkInteger(field, value, rule);
    if (issue === null) {
      values[field] = value as number;
    } else {
      issues.push(issue);
    }
  }
  if (issues.length > 0) {
    return { ok: false, issues };
  }
  const config = { kind, ...values } as TimerConfig;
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
