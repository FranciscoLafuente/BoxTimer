import type { SavedTimer, TimerDraft } from '../domain/types';
import { parseTimerDraft } from '../domain/validation';
import { STARTER_TIMERS } from '../domain/presets';
import type { Clock, IdGenerator, StarterFlag, TimerRepository } from './ports';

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

  /**
   * En el orden elegido por el usuario (el primero, arriba). El repositorio guarda la lista con
   * el primero al final, de modo que lo nuevo se añade al final y aparece arriba.
   */
  async list(): Promise<readonly SavedTimer[]> {
    return [...(await this.repository.list())].reverse();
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
    // Al editar se conserva la posición que el usuario le dio; los nuevos aparecen arriba.
    const stored = isUpdate
      ? existing.map((timer) => (timer.id === saved.id ? saved : timer))
      : [...existing, saved];
    await this.repository.save(stored);
    return saved;
  }

  /** Sube o baja un temporizador una posición; no hace nada si ya está en el extremo. */
  async move(id: string, direction: 'up' | 'down'): Promise<void> {
    const ordered = [...(await this.list())];
    const index = ordered.findIndex((timer) => timer.id === id);
    const target = direction === 'up' ? index - 1 : index + 1;
    const current = ordered[index];
    const other = ordered[target];
    if (current === undefined || other === undefined) {
      return;
    }
    ordered[index] = other;
    ordered[target] = current;
    await this.repository.save(ordered.reverse());
  }

  async remove(id: string): Promise<void> {
    const existing = await this.repository.list();
    await this.repository.save(existing.filter((timer) => timer.id !== id));
  }
}

/**
 * Guarda los temporizadores iniciales (p. ej. Tabata) una sola vez. Quedan como los del usuario:
 * se pueden editar, reordenar y borrar, y no vuelven a aparecer aunque se borren.
 */
export async function seedStarterTimers(library: TimerLibrary, flag: StarterFlag): Promise<void> {
  if (flag.isSet()) {
    return;
  }
  try {
    // En orden inverso: el primero de la lista queda arriba.
    for (const draft of [...STARTER_TIMERS].reverse()) {
      await library.save(draft);
    }
  } catch {
    // Biblioteca llena o sin almacenamiento: la app funciona igual sin los iniciales.
  }
  flag.set();
}
