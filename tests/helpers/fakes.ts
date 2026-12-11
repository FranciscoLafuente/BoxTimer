import type { Clock, CueSink, Scheduler } from '../../src/application/ports';
import type { Cue } from '../../src/domain/cues';

export class FakeClock implements Clock {
  private time = 1_000_000;

  now(): number {
    return this.time;
  }

  advance(ms: number): void {
    this.time += ms;
  }
}

/** Planificador manual: las tareas solo se ejecutan cuando el test llama a `run()`. */
export class FakeScheduler implements Scheduler {
  private readonly tasks = new Set<() => void>();

  get activeCount(): number {
    return this.tasks.size;
  }

  every(_intervalMs: number, task: () => void): () => void {
    this.tasks.add(task);
    return () => {
      this.tasks.delete(task);
    };
  }

  run(): void {
    [...this.tasks].forEach((task) => {
      task();
    });
  }
}

export class CueRecorder implements CueSink {
  readonly cues: Cue[] = [];

  play(cue: Cue): void {
    this.cues.push(cue);
  }

  get types(): string[] {
    return this.cues.map((cue) =>
      cue.type === 'countdownTick' ? `tick${String(cue.secondsLeft)}` : cue.type,
    );
  }
}
