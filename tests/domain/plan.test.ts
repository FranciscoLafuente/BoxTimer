import { describe, expect, it } from 'vitest';
import { buildPlan, compilePlan } from '../../src/domain/plan';
import type { Phase, TimerConfig } from '../../src/domain/types';

const kinds = (config: TimerConfig): string[] =>
  compilePlan(config).phases.map((phase) => phase.kind);

describe('compilePlan - intervals', () => {
  const base = {
    kind: 'intervals',
    prepareSec: 10,
    workSec: 20,
    restSec: 10,
    rounds: 3,
    sets: 1,
    setRestSec: 0,
    cooldownSec: 0,
  } as const;

  it('alterna trabajo y descanso y omite el último descanso', () => {
    expect(kinds(base)).toEqual(['prepare', 'work', 'rest', 'work', 'rest', 'work']);
  });

  it('calcula la duración total', () => {
    expect(compilePlan(base).totalMs).toBe((10 + 3 * 20 + 2 * 10) * 1000);
  });

  it('omite fases con duración 0', () => {
    expect(kinds({ ...base, prepareSec: 0, restSec: 0 })).toEqual(['work', 'work', 'work']);
  });

  it('inserta descanso de serie solo entre series y cooldown al final', () => {
    const plan = compilePlan({ ...base, rounds: 2, sets: 2, setRestSec: 30, cooldownSec: 5 });
    expect(plan.phases.map((phase) => phase.kind)).toEqual([
      'prepare',
      'work',
      'rest',
      'work',
      'setRest',
      'work',
      'rest',
      'work',
      'cooldown',
    ]);
  });

  it('numera rondas y series', () => {
    const plan = compilePlan({ ...base, rounds: 2, sets: 2, setRestSec: 30 });
    const works = plan.phases.filter((phase) => phase.kind === 'work');
    expect(works.map((phase) => [phase.set, phase.round])).toEqual([
      [1, 1],
      [1, 2],
      [2, 1],
      [2, 2],
    ]);
    expect(works.every((phase) => phase.totalRounds === 2 && phase.totalSets === 2)).toBe(true);
  });
});

describe('compilePlan - otros tipos', () => {
  it('emom: un intervalo de trabajo por ronda', () => {
    const plan = compilePlan({ kind: 'emom', prepareSec: 10, intervalSec: 60, rounds: 4 });
    expect(plan.phases).toHaveLength(5);
    expect(plan.totalMs).toBe((10 + 4 * 60) * 1000);
    expect(plan.phases[4]?.round).toBe(4);
  });

  it('amrap: cuenta atrás única', () => {
    const plan = compilePlan({ kind: 'amrap', prepareSec: 0, durationSec: 720 });
    expect(plan.phases).toHaveLength(1);
    expect(plan.phases[0]).toMatchObject({ kind: 'timer', direction: 'down' });
    expect(plan.totalMs).toBe(720_000);
  });

  it('fortime con límite cuenta hacia arriba con duración', () => {
    const plan = compilePlan({ kind: 'fortime', prepareSec: 5, capSec: 600 });
    expect(plan.phases[1]).toMatchObject({ direction: 'up', durationMs: 600_000 });
    expect(plan.totalMs).toBe(605_000);
  });

  it('fortime sin límite no tiene duración total', () => {
    const plan = compilePlan({ kind: 'fortime', prepareSec: 0, capSec: 0 });
    expect(plan.totalMs).toBeNull();
    expect(plan.phases[0]?.durationMs).toBeNull();
  });

  it('stopwatch: una sola fase hacia arriba y sin duración', () => {
    const plan = compilePlan({ kind: 'stopwatch' });
    expect(plan.phases).toHaveLength(1);
    expect(plan.phases[0]).toMatchObject({ kind: 'timer', direction: 'up', durationMs: null });
    expect(plan.totalMs).toBeNull();
  });

  it('countdown: una fase', () => {
    expect(compilePlan({ kind: 'countdown', durationSec: 90 }).totalMs).toBe(90_000);
  });
});

describe('buildPlan', () => {
  const open: Phase = {
    kind: 'timer',
    durationMs: null,
    direction: 'up',
    round: 0,
    totalRounds: 0,
    set: 0,
    totalSets: 0,
  };

  it('rechaza un plan vacío', () => {
    expect(() => buildPlan([])).toThrow(RangeError);
  });

  it('rechaza una fase sin duración que no sea la última', () => {
    expect(() => buildPlan([open, { ...open, durationMs: 1000, direction: 'down' }])).toThrow(
      RangeError,
    );
  });
});

describe('compilePlan - custom', () => {
  const config = {
    kind: 'custom',
    prepareSec: 0,
    blocks: [
      { rounds: 2, workSec: 40, restSec: 10, blockRestSec: 30 },
      { rounds: 2, workSec: 60, restSec: 0, blockRestSec: 40 },
      { rounds: 1, workSec: 90, restSec: 10, blockRestSec: 99 },
    ],
  } as const;

  it('encadena series distintas con su descanso entre ellas e ignora el del final', () => {
    const plan = compilePlan(config);
    expect(plan.phases.map((phase) => [phase.kind, phase.durationMs])).toEqual([
      ['work', 40_000],
      ['rest', 10_000],
      ['work', 40_000],
      ['setRest', 30_000],
      ['work', 60_000],
      ['work', 60_000],
      ['setRest', 40_000],
      ['work', 90_000],
    ]);
    expect(plan.totalMs).toBe((40 + 10 + 40 + 30 + 60 + 60 + 40 + 90) * 1000);
  });

  it('numera rondas dentro de cada serie y series sobre el total', () => {
    const work = compilePlan(config).phases.filter((phase) => phase.kind === 'work');
    expect(
      work.map((phase) => `${phase.round}/${phase.totalRounds}·${phase.set}/${phase.totalSets}`),
    ).toEqual(['1/2·1/3', '2/2·1/3', '1/2·2/3', '2/2·2/3', '1/1·3/3']);
  });
});
