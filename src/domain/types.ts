/**
 * Modelo de dominio. Sin dependencias de navegador, de UI ni de almacenamiento.
 * Todas las duraciones de configuración se expresan en segundos enteros; el plan
 * compilado trabaja en milisegundos.
 */

export type TimerKind = 'intervals' | 'emom' | 'amrap' | 'fortime' | 'countdown' | 'stopwatch';

export const TIMER_KINDS: readonly TimerKind[] = [
  'intervals',
  'emom',
  'amrap',
  'fortime',
  'countdown',
  'stopwatch',
];

export interface IntervalsConfig {
  readonly kind: 'intervals';
  readonly prepareSec: number;
  readonly workSec: number;
  readonly restSec: number;
  readonly rounds: number;
  readonly sets: number;
  readonly setRestSec: number;
  readonly cooldownSec: number;
}

export interface EmomConfig {
  readonly kind: 'emom';
  readonly prepareSec: number;
  readonly intervalSec: number;
  readonly rounds: number;
}

export interface AmrapConfig {
  readonly kind: 'amrap';
  readonly prepareSec: number;
  readonly durationSec: number;
}

export interface ForTimeConfig {
  readonly kind: 'fortime';
  readonly prepareSec: number;
  /** Tiempo límite en segundos. 0 = sin límite (cronómetro). */
  readonly capSec: number;
}

export interface CountdownConfig {
  readonly kind: 'countdown';
  readonly durationSec: number;
}

/** Cronómetro libre: cuenta hacia arriba sin límite ni parámetros. */
export interface StopwatchConfig {
  readonly kind: 'stopwatch';
}

export type TimerConfig =
  IntervalsConfig | EmomConfig | AmrapConfig | ForTimeConfig | CountdownConfig | StopwatchConfig;

export type ConfigOf<K extends TimerKind> = Extract<TimerConfig, { kind: K }>;

/** Nombres de campo numéricos editables de una configuración. */
export type ConfigField<K extends TimerKind> = Exclude<keyof ConfigOf<K>, 'kind'>;

export interface TimerDraft {
  readonly name: string;
  readonly config: TimerConfig;
}

export interface SavedTimer extends TimerDraft {
  readonly id: string;
  /** Epoch ms de la última modificación. */
  readonly updatedAt: number;
}

export type PhaseKind = 'prepare' | 'work' | 'rest' | 'setRest' | 'cooldown' | 'timer';

export interface Phase {
  readonly kind: PhaseKind;
  /** null = sin duración (cuenta hacia arriba hasta que el usuario termine). */
  readonly durationMs: number | null;
  readonly direction: 'down' | 'up';
  /** Ronda actual (1..totalRounds); 0 si la fase no pertenece a ninguna. */
  readonly round: number;
  readonly totalRounds: number;
  readonly set: number;
  readonly totalSets: number;
}

export interface Plan {
  readonly phases: readonly Phase[];
  /** Instante de inicio (ms desde el comienzo) de cada fase. */
  readonly startsMs: readonly number[];
  /** Duración total; null si la última fase no tiene límite. */
  readonly totalMs: number | null;
}
