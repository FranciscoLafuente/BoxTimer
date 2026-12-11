import { describe, expect, it } from 'vitest';
import { formatClock, formatSeconds, splitMinutesSeconds } from '../../src/domain/time';

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [999, '0:00'],
    [1_000, '0:01'],
    [59_999, '0:59'],
    [60_000, '1:00'],
    [3_599_000, '59:59'],
    [3_600_000, '1:00:00'],
    [3_723_000, '1:02:03'],
  ])('floor %i ms -> %s', (ms, expected) => {
    expect(formatClock(ms)).toBe(expected);
  });

  it('con ceil redondea hacia arriba (cuentas atrás)', () => {
    expect(formatClock(1, 'ceil')).toBe('0:01');
    expect(formatClock(59_001, 'ceil')).toBe('1:00');
    expect(formatClock(0, 'ceil')).toBe('0:00');
  });

  it('trata negativos como 0', () => {
    expect(formatClock(-5000)).toBe('0:00');
  });
});

describe('utilidades de segundos', () => {
  it('formatSeconds y splitMinutesSeconds', () => {
    expect(formatSeconds(125)).toBe('2:05');
    expect(splitMinutesSeconds(125)).toEqual({ minutes: 2, seconds: 5 });
  });
});
