import type { TimerConfig } from '../../src/domain/types';

/** Configuraciones de ejemplo para los tests (la app ya no ofrece plantillas). */
export interface Preset {
  /** Identificador estable; el nombre visible se resuelve por i18n (`preset.<id>`). */
  readonly id: string;
  readonly config: TimerConfig;
}

export const PRESETS: readonly Preset[] = [
  {
    id: 'tabata',
    config: {
      kind: 'intervals',
      prepareSec: 10,
      workSec: 20,
      restSec: 10,
      rounds: 8,
      sets: 1,
      setRestSec: 0,
      cooldownSec: 0,
    },
  },
  {
    id: 'hiit4020',
    config: {
      kind: 'intervals',
      prepareSec: 10,
      workSec: 40,
      restSec: 20,
      rounds: 10,
      sets: 1,
      setRestSec: 0,
      cooldownSec: 0,
    },
  },
  { id: 'emom10', config: { kind: 'emom', prepareSec: 10, intervalSec: 60, rounds: 10 } },
  { id: 'emom20', config: { kind: 'emom', prepareSec: 10, intervalSec: 60, rounds: 20 } },
  { id: 'amrap12', config: { kind: 'amrap', prepareSec: 10, durationSec: 12 * 60 } },
  { id: 'amrap20', config: { kind: 'amrap', prepareSec: 10, durationSec: 20 * 60 } },
  { id: 'fortime15', config: { kind: 'fortime', prepareSec: 10, capSec: 15 * 60 } },
  { id: 'stopwatch', config: { kind: 'fortime', prepareSec: 0, capSec: 0 } },
  { id: 'rest60', config: { kind: 'countdown', durationSec: 60 } },
];
