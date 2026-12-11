import { beforeEach, describe, expect, it } from 'vitest';
import { TimerSession } from '../../src/application/session';
import { compilePlan } from '../../src/domain/plan';
import type { TimerConfig } from '../../src/domain/types';
import { CueRecorder, FakeClock, FakeScheduler } from '../helpers/fakes';

const intervals: TimerConfig = {
  kind: 'intervals',
  prepareSec: 0,
  workSec: 10,
  restSec: 5,
  rounds: 2,
  sets: 1,
  setRestSec: 0,
  cooldownSec: 0,
};
// work 0-10 | rest 10-15 | work 15-25

describe('TimerSession', () => {
  let clock: FakeClock;
  let scheduler: FakeScheduler;
  let cues: CueRecorder;

  const create = (config: TimerConfig = intervals): TimerSession =>
    new TimerSession(compilePlan(config), { clock, scheduler, cues });

  const advance = (session: TimerSession, ms: number): void => {
    clock.advance(ms);
    scheduler.run();
    expect(session.snapshot).toBeDefined();
  };

  beforeEach(() => {
    clock = new FakeClock();
    scheduler = new FakeScheduler();
    cues = new CueRecorder();
  });

  it('empieza en estado listo y sin avisos', () => {
    const session = create();
    expect(session.snapshot.status).toBe('ready');
    expect(session.snapshot.state.totalElapsedMs).toBe(0);
    expect(cues.cues).toHaveLength(0);
    expect(scheduler.activeCount).toBe(0);
  });

  it('al iniciar avisa de la primera fase y programa ticks', () => {
    const session = create();
    session.start();
    expect(session.snapshot.status).toBe('running');
    expect(cues.types).toEqual(['phaseStart']);
    expect(scheduler.activeCount).toBe(1);
  });

  it('el tiempo sigue el reloj aunque los ticks se retrasen', () => {
    const session = create();
    session.start();
    advance(session, 12_300);
    expect(session.snapshot.state.phase.kind).toBe('rest');
    expect(session.snapshot.state.totalElapsedMs).toBe(12_300);
  });

  it('emite pitidos, cambios de fase y final en orden', () => {
    const session = create();
    session.start();
    for (let i = 0; i < 250; i += 1) {
      advance(session, 100);
    }
    expect(session.snapshot.status).toBe('finished');
    expect(cues.types).toEqual([
      'phaseStart',
      'tick3',
      'tick2',
      'tick1',
      'phaseStart', // descanso
      'tick3',
      'tick2',
      'tick1',
      'phaseStart', // segunda ronda
      'tick3',
      'tick2',
      'tick1',
      'finish',
    ]);
    expect(scheduler.activeCount).toBe(0);
  });

  it('la pausa congela el tiempo y reanudar continúa', () => {
    const session = create();
    session.start();
    advance(session, 4_000);
    session.pause();
    expect(session.snapshot.status).toBe('paused');
    expect(scheduler.activeCount).toBe(0);
    clock.advance(60_000);
    session.resume();
    expect(session.snapshot.state.totalElapsedMs).toBe(4_000);
    advance(session, 1_000);
    expect(session.snapshot.state.totalElapsedMs).toBe(5_000);
  });

  it('toggle alterna pausa y reanudación', () => {
    const session = create();
    session.start();
    session.toggle();
    expect(session.snapshot.status).toBe('paused');
    session.toggle();
    expect(session.snapshot.status).toBe('running');
  });

  it('skipNext salta al inicio de la siguiente fase y avisa', () => {
    const session = create();
    session.start();
    session.skipNext();
    expect(session.snapshot.state.phase.kind).toBe('rest');
    expect(session.snapshot.state.phaseElapsedMs).toBe(0);
    expect(cues.types.at(-1)).toBe('phaseStart');
  });

  it('skipNext en la última fase termina el entrenamiento', () => {
    const session = create({ kind: 'countdown', durationSec: 30 });
    session.start();
    session.skipNext();
    expect(session.snapshot.status).toBe('finished');
    expect(cues.types.at(-1)).toBe('finish');
  });

  it('skipPrevious reinicia la fase si lleva tiempo y retrocede si acaba de empezar', () => {
    const session = create();
    session.start();
    session.skipNext(); // descanso
    advance(session, 3_000);
    session.skipPrevious(); // reinicia el descanso
    expect(session.snapshot.state.phase.kind).toBe('rest');
    expect(session.snapshot.state.phaseElapsedMs).toBe(0);
    session.skipPrevious(); // acaba de empezar: vuelve al trabajo
    expect(session.snapshot.state.phase.kind).toBe('work');
    expect(session.snapshot.state.phaseIndex).toBe(0);
  });

  it('saltar estando en pausa actualiza el estado sin avisos', () => {
    const session = create();
    session.start();
    session.pause();
    const before = cues.cues.length;
    session.skipNext();
    expect(session.snapshot.status).toBe('paused');
    expect(session.snapshot.state.phase.kind).toBe('rest');
    expect(cues.cues).toHaveLength(before);
  });

  it('finish termina un cronómetro sin límite y congela el tiempo', () => {
    const session = create({ kind: 'fortime', prepareSec: 0, capSec: 0 });
    session.start();
    advance(session, 65_000);
    session.finish();
    expect(session.snapshot.status).toBe('finished');
    expect(session.snapshot.state.totalElapsedMs).toBe(65_000);
    clock.advance(10_000);
    scheduler.run();
    expect(session.snapshot.state.totalElapsedMs).toBe(65_000);
    expect(cues.types.at(-1)).toBe('finish');
  });

  it('registra marcas solo mientras corre', () => {
    const session = create({ kind: 'fortime', prepareSec: 0, capSec: 0 });
    session.addMark();
    session.start();
    advance(session, 30_000);
    session.addMark();
    advance(session, 30_000);
    session.addMark();
    session.pause();
    session.addMark();
    expect(session.snapshot.marks).toEqual([30_000, 60_000]);
  });

  it('reset devuelve al estado inicial y borra las marcas', () => {
    const session = create({ kind: 'amrap', prepareSec: 0, durationSec: 60 });
    session.start();
    advance(session, 10_000);
    session.addMark();
    session.reset();
    expect(session.snapshot.status).toBe('ready');
    expect(session.snapshot.marks).toEqual([]);
    expect(session.snapshot.state.totalElapsedMs).toBe(0);
    session.start();
    expect(session.snapshot.status).toBe('running');
  });

  it('notifica a los suscriptores y permite darse de baja', () => {
    const session = create();
    const seen: string[] = [];
    const unsubscribe = session.subscribe((snapshot) => seen.push(snapshot.status));
    session.start();
    unsubscribe();
    session.pause();
    expect(seen).toEqual(['running']);
  });

  it('ignora operaciones inválidas según el estado', () => {
    const session = create();
    session.pause();
    session.resume();
    session.skipNext();
    session.skipPrevious();
    session.finish();
    expect(session.snapshot.status).toBe('ready');
    session.start();
    session.start();
    expect(cues.types).toEqual(['phaseStart']);
  });

  it('dispose cancela los ticks', () => {
    const session = create();
    session.start();
    session.dispose();
    expect(scheduler.activeCount).toBe(0);
  });
});
