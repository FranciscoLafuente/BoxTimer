import type { SavedTimer, TimerDraft } from '../domain/types';
import { parseTimerDraft } from '../domain/validation';
import type { Clock, IdGenerator, TimerRepository } from './ports';

export const MAX_SAVED_TIMERS = 100;

export class LibraryFullError extends Error {
  constructor() {
    super(`No se pueden guardar más de ${String(MAX_SAVED_TIMERS)} temporizadores.`);
    this.name = 'LibraryFullError';
  }
}

export class InvalidTimerError extends Error {
  constructor() {
    super('El temporizador no es válido.');
    this.name = 'InvalidTimerError';
  }
}

/** Casos de uso sobre los temporizadores guardados. */
export class TimerLibrary {
  constructor(
    private readonly repository: TimerRepository,
    private readonly clock: Clock,
    private readonly newId: IdGenerator,
  ) {}

  /** Más recientes primero. */
  async list(): Promise<readonly SavedTimer[]> {
    const timers = await this.repository.list();
    return [...timers].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async get(id: string): Promise<SavedTimer | undefined> {
    return (await this.repository.list()).find((timer) => timer.id === id);
  }

  /** Crea (sin id) o actualiza (con id) un temporizador. Revalida siempre: defensa en profundidad. */
  async save(draft: TimerDraft, id?: string): Promise<SavedTimer> {
    const parsed = parseTimerDraft(draft);
    if (!parsed.ok) {
      throw new InvalidTimerError();
    }
    const existing = await this.repository.list();
    const isUpdate = id !== undefined && existing.some((timer) => timer.id === id);
    if (!isUpdate && existing.length >= MAX_SAVED_TIMERS) {
      throw new LibraryFullError();
    }
    const saved: SavedTimer = {
      id: isUpdate ? id : this.newId(),
      updatedAt: this.clock.now(),
      ...parsed.value,
    };
    const others = existing.filter((timer) => timer.id !== saved.id);
    await this.repository.save([...others, saved]);
    return saved;
  }

  async remove(id: string): Promise<void> {
    const existing = await this.repository.list();
    await this.repository.save(existing.filter((timer) => timer.id !== id));
  }
}
