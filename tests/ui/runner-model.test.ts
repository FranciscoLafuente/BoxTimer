import { describe, expect, it } from 'vitest';
import { compilePlan } from '../../src/domain/plan';
import { stateAt } from '../../src/domain/progress';
import { BLOCK_FIELDS, EDITOR_FIELDS } from '../../src/ui/views/editor-fields';
import { BLOCK_RULES, FIELD_RULES } from '../../src/domain/validation';
import { TIMER_KINDS } from '../../src/domain/types';
import { I18n } from '../../src/i18n';
import {
  clockSize,
  lapEntries,
  lapTimes,
  mainBlockStart,
  counters,
  phaseProgress,
} from '../../src/ui/views/runner-model';
import { describeConfig, totalDuration } from '../../src/ui/format';
import { describeIssue } from '../../src/ui/issues';

describe('runner-model', () => {
  it('lapTimes mide cada vuelta desde la anterior (o desde el origen)', () => {
    expect(lapTimes([70_000, 130_000, 200_000], 10_000)).toEqual([60_000, 60_000, 70_000]);
    expect(lapTimes([], 0)).toEqual([]);
  });

  it('lapEntries devuelve las últimas N, la más reciente primero', () => {
    const entries = lapEntries([10, 20, 30, 40], 0, 2);
    expect(entries.map((entry) => entry.n)).toEqual([4, 3]);
    expect(lapEntries([10, 20], 0, Infinity).map((entry) => entry.n)).toEqual([2, 1]);
  });

  it('mainBlockStart es el inicio de la última fase', () => {
    const plan = compilePlan({ kind: 'fortime', prepareSec: 10, capSec: 0 });
    expect(mainBlockStart(plan)).toBe(10_000);
  });

  it('phaseProgress se acota entre 0 y 1 y es 0 sin duración', () => {
    const plan = compilePlan({ kind: 'countdown', durationSec: 10 });
    const phase = plan.phases[0]!;
    expect(phaseProgress(phase, 2_500)).toBe(0.25);
    expect(phaseProgress(phase, 99_999)).toBe(1);
    const open = compilePlan({ kind: 'fortime', prepareSec: 0, capSec: 0 }).phases[0]!;
    expect(phaseProgress(open, 5_000)).toBe(0);
  });

  it('clockSize clasifica por número de caracteres', () => {
    expect(clockSize('0:20')).toBe('short');
    expect(clockSize('10:00')).toBe('medium');
    expect(clockSize('1:00:00')).toBe('long');
  });

  it('counters: series y rondas restantes según la fase', () => {
    const plan = compilePlan({
      kind: 'intervals',
      prepareSec: 5,
      workSec: 10,
      restSec: 5,
      rounds: 2,
      sets: 2,
      setRestSec: 8,
      cooldownSec: 0,
    });
    const at = (ms: number, finished = false): ReturnType<typeof counters> =>
      counters(plan, stateAt(plan, ms), finished);
    expect(at(0)).toEqual({ sets: 2, rounds: 2 }); // preparación: el total
    expect(at(5_000)).toEqual({ sets: 2, rounds: 2 }); // trabajo 1.ª ronda
    expect(at(15_000)).toEqual({ sets: 2, rounds: 1 }); // descanso: la ronda 1 ya está hecha
    expect(at(20_000)).toEqual({ sets: 2, rounds: 1 }); // trabajo 2.ª ronda
    expect(at(30_000)).toEqual({ sets: 1, rounds: 0 }); // descanso entre series
    expect(at(38_000)).toEqual({ sets: 1, rounds: 2 }); // 2.ª serie
    expect(at(0, true)).toEqual({ sets: 0, rounds: 0 });
  });

  it('counters: sin series si solo hay una y sin contadores sin rondas', () => {
    const emom = compilePlan({ kind: 'emom', prepareSec: 0, intervalSec: 60, rounds: 4 });
    expect(counters(emom, stateAt(emom, 61_000), false)).toEqual({ sets: null, rounds: 3 });
    const countdown = compilePlan({ kind: 'countdown', durationSec: 5 });
    expect(counters(countdown, stateAt(countdown, 0), false)).toEqual({ sets: null, rounds: null });
  });

  it('counters: tras la última ronda (enfriamiento) todo a cero', () => {
    const plan = compilePlan({
      kind: 'intervals',
      prepareSec: 0,
      workSec: 10,
      restSec: 0,
      rounds: 1,
      sets: 2,
      setRestSec: 0,
      cooldownSec: 5,
    });
    expect(counters(plan, stateAt(plan, 20_000), false)).toEqual({ sets: 0, rounds: 0 });
  });
});

describe('editor-fields', () => {
  it('el editor muestra todos los campos que valida el dominio salvo el enfriamiento (DRY)', () => {
    TIMER_KINDS.forEach((kind) => {
      const hidden = kind === 'intervals' ? ['cooldownSec'] : [];
      // Las series del modo personalizado tienen su propio editor (BLOCK_FIELDS).
      expect(EDITOR_FIELDS[kind].map((spec) => spec.key).sort()).toEqual(
        Object.keys(FIELD_RULES[kind])
          .filter((key) => !hidden.includes(key))
          .sort(),
      );
    });
  });

  it('cada campo de serie tiene regla de validación', () => {
    expect(BLOCK_FIELDS.map((spec) => spec.key).sort()).toEqual(Object.keys(BLOCK_RULES).sort());
  });

  it('todas las etiquetas existen en el catálogo', () => {
    const { t } = new I18n('es');
    TIMER_KINDS.forEach((kind) => {
      EDITOR_FIELDS[kind].forEach((spec) => {
        expect(t(spec.labelKey)).not.toBe('');
      });
    });
  });
});

describe('format e issues', () => {
  const { t } = new I18n('es');

  it('describeConfig cubre todos los tipos', () => {
    expect(
      describeConfig(
        {
          kind: 'custom',
          prepareSec: 0,
          blocks: [
            { rounds: 5, workSec: 40, restSec: 0, blockRestSec: 30 },
            { rounds: 3, workSec: 60, restSec: 0, blockRestSec: 0 },
          ],
        },
        t,
      ),
    ).toBe('Personalizado · 2 series · 8 rondas');
    expect(describeConfig({ kind: 'fortime', prepareSec: 0, capSec: 0 }, t)).toBe('Sin límite');
    expect(describeConfig({ kind: 'fortime', prepareSec: 0, capSec: 900 }, t)).toBe('Límite 15:00');
    expect(describeConfig({ kind: 'countdown', durationSec: 60 }, t)).toBe('Cuenta atrás 1:00');
    expect(describeConfig({ kind: 'emom', prepareSec: 0, intervalSec: 60, rounds: 10 }, t)).toBe(
      'Cada 1:00 · 10 intervalos',
    );
    expect(
      describeConfig(
        {
          kind: 'intervals',
          prepareSec: 0,
          workSec: 20,
          restSec: 10,
          rounds: 8,
          sets: 1,
          setRestSec: 0,
          cooldownSec: 0,
        },
        t,
      ),
    ).toContain('0:20 trabajo');
  });

  it('totalDuration es null para cronómetros sin límite', () => {
    expect(totalDuration({ kind: 'fortime', prepareSec: 0, capSec: 0 })).toBeNull();
    expect(totalDuration({ kind: 'countdown', durationSec: 90 })).toBe('1:30');
  });

  it('describeIssue formatea límites como m:ss en duraciones y como número en contadores', () => {
    const issue = { field: 'x', code: 'outOfRange', min: 1, max: 90 } as const;
    expect(describeIssue(issue, t, true)).toBe('Debe estar entre 0:01 y 1:30.');
    expect(describeIssue(issue, t, false)).toBe('Debe estar entre 1 y 90.');
    expect(describeIssue({ field: 'name', code: 'invalidName' }, t, false)).toContain('nombre');
  });
});
