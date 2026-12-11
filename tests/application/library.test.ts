import { beforeEach, describe, expect, it } from 'vitest';
import {
  InvalidTimerError,
  LibraryFullError,
  MAX_SAVED_TIMERS,
  TimerLibrary,
} from '../../src/application/library';
import type { TimerRepository } from '../../src/application/ports';
import { PRESETS } from '../../src/domain/presets';
import type { SavedTimer } from '../../src/domain/types';
import { FakeClock } from '../helpers/fakes';

class MemoryRepository implements TimerRepository {
  timers: readonly SavedTimer[] = [];

  list(): Promise<readonly SavedTimer[]> {
    return Promise.resolve(this.timers);
  }

  save(timers: readonly SavedTimer[]): Promise<void> {
    this.timers = timers;
    return Promise.resolve();
  }
}

const config = PRESETS[0]!.config;

describe('TimerLibrary', () => {
  let repository: MemoryRepository;
  let clock: FakeClock;
  let library: TimerLibrary;
  let counter: number;

  beforeEach(() => {
    repository = new MemoryRepository();
    clock = new FakeClock();
    counter = 0;
    library = new TimerLibrary(repository, clock, () => `id-${String(++counter)}`);
  });

  it('crea un temporizador con id y fecha', async () => {
    const saved = await library.save({ name: 'WOD', config });
    expect(saved).toMatchObject({ id: 'id-1', name: 'WOD', updatedAt: clock.now() });
    expect(await library.list()).toHaveLength(1);
  });

  it('actualiza un temporizador existente sin duplicarlo', async () => {
    const first = await library.save({ name: 'WOD', config });
    clock.advance(1000);
    const updated = await library.save({ name: 'WOD 2', config }, first.id);
    expect(updated.id).toBe(first.id);
    expect(updated.updatedAt).toBeGreaterThan(first.updatedAt);
    expect(await library.list()).toHaveLength(1);
    expect((await library.get(first.id))?.name).toBe('WOD 2');
  });

  it('si el id no existe crea uno nuevo en lugar de usar el recibido', async () => {
    const saved = await library.save({ name: 'WOD', config }, 'inventado');
    expect(saved.id).toBe('id-1');
  });

  it('lista los más recientes primero', async () => {
    await library.save({ name: 'A', config });
    clock.advance(10);
    await library.save({ name: 'B', config });
    expect((await library.list()).map((timer) => timer.name)).toEqual(['B', 'A']);
  });

  it('borra por id', async () => {
    const saved = await library.save({ name: 'A', config });
    await library.remove(saved.id);
    expect(await library.list()).toEqual([]);
    expect(await library.get(saved.id)).toBeUndefined();
  });

  it('rechaza borradores inválidos aunque la UI no los hubiera validado', async () => {
    await expect(library.save({ name: '', config })).rejects.toBeInstanceOf(InvalidTimerError);
    await expect(
      library.save({ name: 'x', config: { ...PRESETS[0]!.config, kind: 'emom' } as never }),
    ).rejects.toBeInstanceOf(InvalidTimerError);
  });

  it('limita el número de temporizadores guardados', async () => {
    for (let i = 0; i < MAX_SAVED_TIMERS; i += 1) {
      await library.save({ name: `T${String(i)}`, config });
    }
    await expect(library.save({ name: 'extra', config })).rejects.toBeInstanceOf(LibraryFullError);
    const existing = (await library.list())[0]!;
    await expect(library.save({ name: 'ok', config }, existing.id)).resolves.toBeDefined();
  });
});
