import { detectCues, DEFAULT_COUNTDOWN_FROM } from '../domain/cues';
import { stateAt } from '../domain/progress';
import type { PlanState } from '../domain/progress';
import type { Plan } from '../domain/types';
import type { Clock, CueSink, Scheduler } from './ports';

export type SessionStatus = 'ready' | 'running' | 'paused' | 'finished';

export interface SessionSnapshot {
  readonly status: SessionStatus;
  readonly state: PlanState;
  /** Instantes (ms totales) en que el usuario marcó una vuelta o ronda. */
  readonly marks: readonly number[];
}

export interface SessionDeps {
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  readonly cues: CueSink;
  readonly countdownFrom?: number;
  readonly tickMs?: number;
}

type Listener = (snapshot: SessionSnapshot) => void;

const DEFAULT_TICK_MS = 100;
/** Si se lleva más de esto en la fase, "anterior" reinicia la fase en vez de retroceder. */
const RESTART_THRESHOLD_MS = 2000;

/**
 * Orquesta la ejecución de un plan. El tiempo se deriva SIEMPRE del reloj
 * (no se cuentan ticks), así que no acumula deriva ni se rompe si el navegador
 * retrasa los temporizadores.
 */
export class TimerSession {
  private status: SessionStatus = 'ready';
  private baseElapsedMs = 0;
  private resumedAt = 0;
  private marks: number[] = [];
  private lastState: PlanState | null = null;
  private cancelTick: (() => void) | null = null;
  private readonly listeners = new Set<Listener>();
  private current: SessionSnapshot;

  constructor(
    private readonly plan: Plan,
    private readonly deps: SessionDeps,
  ) {
    this.current = this.buildSnapshot(stateAt(plan, 0));
  }

  get snapshot(): SessionSnapshot {
    return this.current;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  start(): void {
    if (this.status !== 'ready') {
      return;
    }
    this.baseElapsedMs = 0;
    this.lastState = null;
    this.status = 'running';
    this.resumedAt = this.deps.clock.now();
    this.scheduleTicks();
    this.evaluate();
  }

  pause(): void {
    if (this.status !== 'running') {
      return;
    }
    this.baseElapsedMs = this.elapsedMs();
    this.status = 'paused';
    this.stopTicks();
    this.publish(stateAt(this.plan, this.baseElapsedMs));
  }

  resume(): void {
    if (this.status !== 'paused') {
      return;
    }
    this.status = 'running';
    this.resumedAt = this.deps.clock.now();
    this.scheduleTicks();
    this.evaluate();
  }

  toggle(): void {
    if (this.status === 'running') {
      this.pause();
    } else if (this.status === 'paused') {
      this.resume();
    }
  }

  /** Vuelve al estado inicial sin crear otra sesión. */
  reset(): void {
    this.stopTicks();
    this.status = 'ready';
    this.baseElapsedMs = 0;
    this.marks = [];
    this.lastState = null;
    this.publish(stateAt(this.plan, 0));
  }

  skipNext(): void {
    const index = this.lastState?.phaseIndex;
    if (!this.isActive() || index === undefined) {
      return;
    }
    const target = this.plan.startsMs[index + 1];
    if (target === undefined) {
      this.finish();
    } else {
      this.seek(target);
    }
  }

  skipPrevious(): void {
    const state = this.lastState;
    if (!this.isActive() || state === null) {
      return;
    }
    const restart = state.phaseElapsedMs > RESTART_THRESHOLD_MS;
    const index = restart ? state.phaseIndex : Math.max(0, state.phaseIndex - 1);
    this.seek(this.plan.startsMs[index] ?? 0);
  }

  /** Termina de forma anticipada (imprescindible en cronómetros sin límite). */
  finish(): void {
    if (!this.isActive()) {
      return;
    }
    this.baseElapsedMs = this.elapsedMs();
    this.stopTicks();
    this.status = 'finished';
    this.deps.cues.play({ type: 'finish' });
    this.publish(stateAt(this.plan, this.baseElapsedMs));
  }

  /** Registra una vuelta (For Time) o una ronda completada (AMRAP). */
  addMark(): void {
    if (this.status !== 'running') {
      return;
    }
    this.marks = [...this.marks, this.elapsedMs()];
    this.publish(this.lastState ?? stateAt(this.plan, this.elapsedMs()));
  }

  /** Fuerza una evaluación inmediata (p. ej. al volver a primer plano). */
  tick(): void {
    if (this.status === 'running') {
      this.evaluate();
    }
  }

  dispose(): void {
    this.stopTicks();
    this.listeners.clear();
  }

  private isActive(): boolean {
    return this.status === 'running' || this.status === 'paused';
  }

  private elapsedMs(): number {
    const running = this.status === 'running' ? this.deps.clock.now() - this.resumedAt : 0;
    return this.baseElapsedMs + Math.max(0, running);
  }

  private seek(targetMs: number): void {
    this.baseElapsedMs = targetMs;
    this.resumedAt = this.deps.clock.now();
    if (this.status === 'running') {
      this.evaluate();
    } else {
      this.publish(stateAt(this.plan, targetMs));
    }
  }

  private evaluate(): void {
    const state = stateAt(this.plan, this.elapsedMs());
    const countdownFrom = this.deps.countdownFrom ?? DEFAULT_COUNTDOWN_FROM;
    for (const cue of detectCues(this.lastState, state, countdownFrom)) {
      this.deps.cues.play(cue);
    }
    if (state.finished) {
      this.status = 'finished';
      this.baseElapsedMs = state.totalElapsedMs;
      this.stopTicks();
    }
    this.publish(state);
  }

  private publish(state: PlanState): void {
    this.lastState = state;
    this.current = this.buildSnapshot(state);
    this.listeners.forEach((listener) => {
      listener(this.current);
    });
  }

  private buildSnapshot(state: PlanState): SessionSnapshot {
    return { status: this.status, state, marks: this.marks };
  }

  private scheduleTicks(): void {
    this.stopTicks();
    this.cancelTick = this.deps.scheduler.every(this.deps.tickMs ?? DEFAULT_TICK_MS, () => {
      this.tick();
    });
  }

  private stopTicks(): void {
    this.cancelTick?.();
    this.cancelTick = null;
  }
}
