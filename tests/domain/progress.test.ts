import { describe, expect, it } from 'vitest';
import { compilePlan } from '../../src/domain/plan';
import { stateAt } from '../../src/domain/progress';

const tabata = compilePlan({
  kind: 'intervals',
  prepareSec: 10,
  workSec: 20,
  restSec: 10,
  rounds: 2,
  sets: 1,
  setRestSec: 0,
  cooldownSec: 0,
});
// prepare 0-10s | work 10-30 | rest 30-40 | work 40-60

describe('stateAt', () => {
  it('en el instante 0 está al inicio de la primera fase', () => {
    const state = stateAt(tabata, 0);
    expect(state).toMatchObject({ phaseIndex: 0, phaseRemainingMs: 10_000, finished: false });
    expect(state.phase.kind).toBe('prepare');
  });

  it('en la frontera exacta entra en la fase siguiente', () => {
    const state = stateAt(tabata, 10_000);
    expect(state.phase.kind).toBe('work');
    expect(state.phaseElapsedMs).toBe(0);
    expect(state.displayMs).toBe(20_000);
  });

  it('calcula restante dentro de la fase y total', () => {
    const state = stateAt(tabata, 35_500);
    expect(state.phase.kind).toBe('rest');
    expect(state.phaseRemainingMs).toBe(4_500);
    expect(state.totalRemainingMs).toBe(24_500);
  });

  it('termina al llegar a la duración total', () => {
    const state = stateAt(tabata, 60_000);
    expect(state.finished).toBe(true);
    expect(state.phaseIndex).toBe(tabata.phases.length - 1);
    expect(state.totalRemainingMs).toBe(0);
    expect(state.displayMs).toBe(0);
  });

  it('se queda en el final si el tiempo se pasa', () => {
    const state = stateAt(tabata, 9_999_999);
    expect(state.finished).toBe(true);
    expect(state.totalElapsedMs).toBe(60_000);
  });

  it('trata tiempos negativos como 0', () => {
    expect(stateAt(tabata, -50).totalElapsedMs).toBe(0);
  });

  it('un cronómetro sin límite nunca termina y muestra el transcurrido', () => {
    const plan = compilePlan({ kind: 'fortime', prepareSec: 0, capSec: 0 });
    const state = stateAt(plan, 3_723_000);
    expect(state.finished).toBe(false);
    expect(state.phaseRemainingMs).toBeNull();
    expect(state.totalRemainingMs).toBeNull();
    expect(state.displayMs).toBe(3_723_000);
  });

  it('un for time con límite cuenta hacia arriba y termina en el límite', () => {
    const plan = compilePlan({ kind: 'fortime', prepareSec: 0, capSec: 60 });
    expect(stateAt(plan, 12_000).displayMs).toBe(12_000);
    expect(stateAt(plan, 60_000).finished).toBe(true);
  });
});
