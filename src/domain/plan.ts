import { secondsToMs } from './time';
import type {
  AmrapConfig,
  CountdownConfig,
  CustomConfig,
  EmomConfig,
  ForTimeConfig,
  IntervalsConfig,
  Phase,
  PhaseKind,
  Plan,
  TimerConfig,
  TimerKind,
} from './types';

/** Construye un plan a partir de fases ordenadas y calcula los instantes de inicio. */
export function buildPlan(phases: readonly Phase[]): Plan {
  if (phases.length === 0) {
    throw new RangeError('Un plan necesita al menos una fase.');
  }
  const startsMs: number[] = [];
  let cursor = 0;
  phases.forEach((phase, index) => {
    startsMs.push(cursor);
    if (phase.durationMs === null) {
      if (index !== phases.length - 1) {
        throw new RangeError('Solo la última fase puede no tener duración.');
      }
      return;
    }
    cursor += phase.durationMs;
  });
  const last = phases[phases.length - 1];
  return { phases, startsMs, totalMs: last?.durationMs === null ? null : cursor };
}

interface PhaseContext {
  readonly round: number;
  readonly totalRounds: number;
  readonly set: number;
  readonly totalSets: number;
}

const NO_CONTEXT: PhaseContext = { round: 0, totalRounds: 0, set: 0, totalSets: 0 };

function countdownPhase(kind: PhaseKind, seconds: number, context = NO_CONTEXT): Phase {
  return { kind, durationMs: secondsToMs(seconds), direction: 'down', ...context };
}

/** Añade una fase solo si su duración es positiva (las duraciones 0 se omiten). */
function pushIfPositive(
  phases: Phase[],
  kind: PhaseKind,
  seconds: number,
  context = NO_CONTEXT,
): void {
  if (seconds > 0) {
    phases.push(countdownPhase(kind, seconds, context));
  }
}

function compileIntervals(config: IntervalsConfig): Plan {
  const phases: Phase[] = [];
  pushIfPositive(phases, 'prepare', config.prepareSec);
  for (let set = 1; set <= config.sets; set += 1) {
    for (let round = 1; round <= config.rounds; round += 1) {
      const context = { round, totalRounds: config.rounds, set, totalSets: config.sets };
      phases.push(countdownPhase('work', config.workSec, context));
      if (round < config.rounds) {
        pushIfPositive(phases, 'rest', config.restSec, context);
      } else if (set < config.sets) {
        pushIfPositive(phases, 'setRest', config.setRestSec, context);
      }
    }
  }
  pushIfPositive(phases, 'cooldown', config.cooldownSec);
  return buildPlan(phases);
}

function compileCustom(config: CustomConfig): Plan {
  const phases: Phase[] = [];
  pushIfPositive(phases, 'prepare', config.prepareSec);
  const totalSets = config.blocks.length;
  config.blocks.forEach((block, index) => {
    const set = index + 1;
    for (let round = 1; round <= block.rounds; round += 1) {
      const context = { round, totalRounds: block.rounds, set, totalSets };
      phases.push(countdownPhase('work', block.workSec, context));
      if (round < block.rounds) {
        pushIfPositive(phases, 'rest', block.restSec, context);
      } else if (set < totalSets) {
        pushIfPositive(phases, 'setRest', block.blockRestSec, context);
      }
    }
  });
  return buildPlan(phases);
}

function compileEmom(config: EmomConfig): Plan {
  const phases: Phase[] = [];
  pushIfPositive(phases, 'prepare', config.prepareSec);
  for (let round = 1; round <= config.rounds; round += 1) {
    const context = { round, totalRounds: config.rounds, set: 0, totalSets: 0 };
    phases.push(countdownPhase('work', config.intervalSec, context));
  }
  return buildPlan(phases);
}

function compileAmrap(config: AmrapConfig): Plan {
  const phases: Phase[] = [];
  pushIfPositive(phases, 'prepare', config.prepareSec);
  phases.push(countdownPhase('timer', config.durationSec));
  return buildPlan(phases);
}

function compileForTime(config: ForTimeConfig): Plan {
  const phases: Phase[] = [];
  pushIfPositive(phases, 'prepare', config.prepareSec);
  phases.push({
    kind: 'timer',
    durationMs: config.capSec > 0 ? secondsToMs(config.capSec) : null,
    direction: 'up',
    ...NO_CONTEXT,
  });
  return buildPlan(phases);
}

function compileCountdown(config: CountdownConfig): Plan {
  return buildPlan([countdownPhase('timer', config.durationSec)]);
}

function compileStopwatch(): Plan {
  return buildPlan([{ kind: 'timer', durationMs: null, direction: 'up', ...NO_CONTEXT }]);
}

type Compilers = { [K in TimerKind]: (config: Extract<TimerConfig, { kind: K }>) => Plan };

/**
 * Registro de compiladores. Añadir un tipo de temporizador nuevo consiste en
 * añadir una entrada aquí (abierto a extensión, cerrado a modificación).
 */
const COMPILERS: Compilers = {
  intervals: compileIntervals,
  custom: compileCustom,
  emom: compileEmom,
  amrap: compileAmrap,
  fortime: compileForTime,
  countdown: compileCountdown,
  stopwatch: compileStopwatch,
};

export function compilePlan(config: TimerConfig): Plan {
  const compile = COMPILERS[config.kind] as (config: TimerConfig) => Plan;
  return compile(config);
}
