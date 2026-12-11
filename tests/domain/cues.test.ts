import { describe, expect, it } from 'vitest';
import { detectCues } from '../../src/domain/cues';
import { compilePlan } from '../../src/domain/plan';
import { stateAt } from '../../src/domain/progress';

const plan = compilePlan({
  kind: 'intervals',
  prepareSec: 0,
  workSec: 10,
  restSec: 5,
  rounds: 2,
  sets: 1,
  setRestSec: 0,
  cooldownSec: 0,
});
// work 0-10 | rest 10-15 | work 15-25

const at = (ms: number): ReturnType<typeof stateAt> => stateAt(plan, ms);
const types = (previousMs: number | null, nextMs: number): string[] =>
  detectCues(previousMs === null ? null : at(previousMs), at(nextMs)).map((cue) => cue.type);

describe('detectCues', () => {
  it('avisa del inicio de la primera fase', () => {
    expect(types(null, 0)).toEqual(['phaseStart']);
  });

  it('no avisa si no cambia nada relevante', () => {
    expect(types(1_000, 1_100)).toEqual([]);
  });

  it('emite pitidos en los últimos 3 segundos', () => {
    const cues = detectCues(at(6_900), at(7_100));
    expect(cues).toEqual([{ type: 'countdownTick', secondsLeft: 3 }]);
    expect(detectCues(at(7_900), at(8_100))).toEqual([{ type: 'countdownTick', secondsLeft: 2 }]);
    expect(detectCues(at(8_900), at(9_100))).toEqual([{ type: 'countdownTick', secondsLeft: 1 }]);
  });

  it('no emite pitido fuera de la ventana', () => {
    expect(types(5_900, 6_100)).toEqual([]);
  });

  it('respeta una ventana personalizada', () => {
    expect(detectCues(at(4_900), at(5_100), 5)).toEqual([
      { type: 'countdownTick', secondsLeft: 5 },
    ]);
    expect(detectCues(at(6_900), at(7_100), 0)).toEqual([]);
  });

  it('avisa del cambio de fase', () => {
    expect(types(9_950, 10_050)).toEqual(['phaseStart']);
  });

  it('si se saltan varias fases solo avisa de la actual', () => {
    const cues = detectCues(at(1_000), at(16_000));
    expect(cues).toHaveLength(1);
    expect(cues[0]).toMatchObject({ type: 'phaseStart', phase: { kind: 'work', round: 2 } });
  });

  it('avisa del final una sola vez', () => {
    expect(types(24_900, 25_000)).toEqual(['finish']);
    expect(types(25_000, 26_000)).toEqual([]);
  });

  it('no emite pitidos en fases sin duración', () => {
    const open = compilePlan({ kind: 'fortime', prepareSec: 0, capSec: 0 });
    expect(detectCues(stateAt(open, 1_000), stateAt(open, 2_000))).toEqual([]);
  });
});
