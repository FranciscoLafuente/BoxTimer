import type { ConfigOf, TimerConfig, TimerKind } from './types';

const DEFAULTS: { [K in TimerKind]: ConfigOf<K> } = {
  intervals: {
    kind: 'intervals',
    prepareSec: 10,
    workSec: 30,
    restSec: 15,
    rounds: 5,
    sets: 1,
    setRestSec: 60,
    cooldownSec: 0,
  },
  custom: {
    kind: 'custom',
    prepareSec: 10,
    blocks: [
      { rounds: 5, workSec: 40, restSec: 20, blockRestSec: 30 },
      { rounds: 5, workSec: 60, restSec: 20, blockRestSec: 40 },
      { rounds: 5, workSec: 90, restSec: 20, blockRestSec: 0 },
    ],
  },
  emom: { kind: 'emom', prepareSec: 10, intervalSec: 60, rounds: 10 },
  amrap: { kind: 'amrap', prepareSec: 10, durationSec: 10 * 60 },
  fortime: { kind: 'fortime', prepareSec: 10, capSec: 0 },
  countdown: { kind: 'countdown', durationSec: 60 },
  stopwatch: { kind: 'stopwatch' },
};

export function defaultConfig(kind: TimerKind): TimerConfig {
  return DEFAULTS[kind];
}
