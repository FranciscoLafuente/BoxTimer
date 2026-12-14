import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../../src/domain/presets';
import { PRESETS } from '../helpers/presets';
import { TIMER_KINDS } from '../../src/domain/types';
import {
  FIELD_RULES,
  MAX_NAME_LENGTH,
  parseSavedTimer,
  parseTimerConfig,
  parseTimerDraft,
  sanitizeName,
} from '../../src/domain/validation';

const validIntervals = {
  kind: 'intervals',
  prepareSec: 10,
  workSec: 20,
  restSec: 10,
  rounds: 8,
  sets: 1,
  setRestSec: 0,
  cooldownSec: 0,
};

const issueCodes = (input: unknown): string[] => {
  const result = parseTimerConfig(input);
  return result.ok ? [] : result.issues.map((issue) => `${issue.field}:${issue.code}`);
};

describe('parseTimerConfig', () => {
  it('acepta todas las configuraciones por defecto y las plantillas', () => {
    TIMER_KINDS.forEach((kind) => {
      expect(parseTimerConfig(defaultConfig(kind)).ok).toBe(true);
    });
    PRESETS.forEach((preset) => {
      expect(parseTimerConfig(preset.config).ok).toBe(true);
    });
  });

  it.each([null, undefined, 42, 'texto', [], true])('rechaza entrada no objeto: %j', (input) => {
    expect(issueCodes(input)).toEqual(['config:invalidShape']);
  });

  it('rechaza un tipo desconocido', () => {
    expect(issueCodes({ kind: 'hack' })).toEqual(['kind:invalidKind']);
    expect(issueCodes({ kind: 'constructor' })).toEqual(['kind:invalidKind']);
  });

  it('rechaza números no enteros, cadenas, NaN e Infinity', () => {
    expect(issueCodes({ ...validIntervals, workSec: 1.5 })).toEqual(['workSec:notInteger']);
    expect(issueCodes({ ...validIntervals, workSec: '20' })).toEqual(['workSec:notInteger']);
    expect(issueCodes({ ...validIntervals, workSec: Number.NaN })).toEqual(['workSec:notInteger']);
    expect(issueCodes({ ...validIntervals, workSec: Infinity })).toEqual(['workSec:notInteger']);
  });

  it('rechaza valores fuera de rango con sus límites', () => {
    const result = parseTimerConfig({ ...validIntervals, rounds: 0 });
    expect(result).toEqual({
      ok: false,
      issues: [{ field: 'rounds', code: 'outOfRange', min: 1, max: 99 }],
    });
  });

  it('informa de todos los campos que faltan', () => {
    const issues = issueCodes({ kind: 'intervals' });
    expect(issues).toHaveLength(Object.keys(FIELD_RULES.intervals).length);
  });

  it('ignora campos desconocidos y no los copia', () => {
    const result = parseTimerConfig({ ...validIntervals, evil: '<script>', extra: 1 });
    expect(result.ok).toBe(true);
    expect(result.ok && Object.keys(result.value)).not.toContain('evil');
  });

  it('no se contamina con __proto__ ni propiedades heredadas', () => {
    const polluted = JSON.parse('{"kind":"countdown","__proto__":{"durationSec":10}}') as unknown;
    expect(issueCodes(polluted)).toEqual(['durationSec:notInteger']);
    expect(({} as Record<string, unknown>)['durationSec']).toBeUndefined();
  });

  it('limita el número total de intervalos', () => {
    expect(issueCodes({ ...validIntervals, rounds: 99, sets: 6 })).toEqual([
      'rounds:tooManyIntervals',
    ]);
  });

  it('limita la duración total a 24 horas', () => {
    expect(
      issueCodes({ ...validIntervals, workSec: 5999, restSec: 5999, rounds: 40, sets: 1 }),
    ).toEqual(['config:tooLong']);
  });
});

describe('parseTimerConfig - AMRAP heredado', () => {
  it('lee un AMRAP guardado como For Time con ese tiempo como límite', () => {
    const result = parseTimerConfig({ kind: 'amrap', prepareSec: 10, durationSec: 720 });
    expect(result).toEqual({
      ok: true,
      value: { kind: 'fortime', prepareSec: 10, capSec: 720 },
    });
  });

  it('un AMRAP con datos inválidos sigue siendo inválido', () => {
    expect(parseTimerConfig({ kind: 'amrap', prepareSec: 10, durationSec: 'x' }).ok).toBe(false);
  });
});

describe('parseTimerConfig - custom', () => {
  const block = { rounds: 5, workSec: 40, restSec: 20, blockRestSec: 30 };

  it('acepta series válidas y descarta campos desconocidos de cada serie', () => {
    const result = parseTimerConfig({
      kind: 'custom',
      prepareSec: 10,
      blocks: [{ ...block, extra: 'x' }, block],
    });
    expect(result.ok && result.value).toEqual({
      kind: 'custom',
      prepareSec: 10,
      blocks: [block, block],
    });
  });

  it('señala el campo exacto de la serie que falla', () => {
    expect(
      issueCodes({ kind: 'custom', prepareSec: 0, blocks: [block, { ...block, workSec: 0 }] }),
    ).toEqual(['blocks.1.workSec:outOfRange']);
  });

  it.each([undefined, [], 'x', {}])('exige una lista de series no vacía: %j', (blocks) => {
    expect(issueCodes({ kind: 'custom', prepareSec: 0, blocks })).toEqual(['blocks:invalidShape']);
  });

  it('rechaza series que no son objetos y demasiadas series', () => {
    expect(issueCodes({ kind: 'custom', prepareSec: 0, blocks: [block, 3] })).toEqual([
      'blocks.1:invalidShape',
    ]);
    expect(
      issueCodes({
        kind: 'custom',
        prepareSec: 0,
        blocks: Array.from({ length: 21 }, () => block),
      }),
    ).toEqual(['blocks:tooManyBlocks']);
  });

  it('limita el total de intervalos sumando todas las series', () => {
    const big = { ...block, rounds: 99, workSec: 1, restSec: 0, blockRestSec: 0 };
    expect(
      issueCodes({ kind: 'custom', prepareSec: 0, blocks: Array.from({ length: 6 }, () => big) }),
    ).toEqual(['blocks:tooManyIntervals']);
  });
});

describe('sanitizeName', () => {
  it('recorta, colapsa espacios y limita la longitud', () => {
    expect(sanitizeName('  Mi   WOD  ')).toBe('Mi WOD');
    expect(sanitizeName('a'.repeat(200))).toHaveLength(MAX_NAME_LENGTH);
  });

  it('elimina caracteres de control y marcas bidireccionales', () => {
    expect(sanitizeName('Hola\u0000\n\u202Emundo')).toBe('Hola mundo');
  });

  it('conserva texto con acentos, ñ y emoji', () => {
    expect(sanitizeName('Año 💪 Ñandú')).toBe('Año 💪 Ñandú');
  });
});

describe('parseTimerDraft / parseSavedTimer', () => {
  it('exige nombre no vacío', () => {
    const result = parseTimerDraft({ name: '  \u0000 ', config: validIntervals });
    expect(result).toEqual({ ok: false, issues: [{ field: 'name', code: 'invalidName' }] });
  });

  it('acumula errores de nombre y configuración', () => {
    const result = parseTimerDraft({ name: 5, config: { kind: 'x' } });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.issues.map((issue) => issue.field)).toEqual(['name', 'kind']);
  });

  it('sanea el nombre aceptado', () => {
    const result = parseTimerDraft({ name: ' WOD​ 1 ', config: validIntervals });
    expect(result.ok && result.value.name).toBe('WOD 1');
  });

  it('valida id y fecha del temporizador guardado', () => {
    const ok = parseSavedTimer({ id: 'abc-123', name: 'A', config: validIntervals, updatedAt: 5 });
    expect(ok.ok).toBe(true);
    const bad = parseSavedTimer({ id: '../x', name: 'A', config: validIntervals, updatedAt: -1 });
    expect(!bad.ok && bad.issues.map((issue) => issue.code)).toEqual(['invalidId', 'invalidDate']);
  });

  it('rechaza entrada no objeto', () => {
    expect(parseSavedTimer(null).ok).toBe(false);
    expect(parseTimerDraft('x').ok).toBe(false);
  });
});
