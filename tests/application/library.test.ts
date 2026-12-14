import { beforeEach, describe, expect, it } from 'vitest';
import {
  InvalidTimerError,
  LibraryFullError,
  MAX_SAVED_TIMERS,
  TimerLibrary,
  seedStarterTimers,
} from '../../src/application/library';
import type { StarterFlag, TimerRepository } from '../../src/application/ports';
import { PRESETS } from '../helpers/presets';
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

  it('lista primero el último guardado y editar no cambia su posición', async () => {
    const first = await library.save({ name: 'A', config });
    await library.save({ name: 'B', config });
    clock.advance(1000);
    await library.save({ name: 'A2', config }, first.id);
    expect((await library.list()).map((timer) => timer.name)).toEqual(['B', 'A2']);
  });

  it('mueve un temporizador arriba y abajo y no sale de los extremos', async () => {
    await library.save({ name: 'A', config });
    await library.save({ name: 'B', config });
    await library.save({ name: 'C', config });
    const names = async (): Promise<string[]> => (await library.list()).map((timer) => timer.name);
    expect(await names()).toEqual(['C', 'B', 'A']);
    await library.move('id-1', 'up');
    expect(await names()).toEqual(['C', 'A', 'B']);
    await library.move('id-1', 'up');
    await library.move('id-1', 'up');
    expect(await names()).toEqual(['A', 'C', 'B']);
    await library.move('id-2', 'down');
    await library.move('id-2', 'down');
    expect(await names()).toEqual(['A', 'C', 'B']);
    await library.move('inexistente', 'down');
    expect(await names()).toEqual(['A', 'C', 'B']);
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

describe('seedStarterTimers', () => {
  class MemoryFlag implements StarterFlag {
    value = false;
    isSet(): boolean {
      return this.value;
    }
    set(): void {
      this.value = true;
    }
  }

  const build = (): { library: TimerLibrary; repository: MemoryRepository } => {
    const repository = new MemoryRepository();
    let counter = 0;
    const library = new TimerLibrary(repository, new FakeClock(), () => `id-${String(++counter)}`);
    return { library, repository };
  };

  it('guarda Tabata una sola vez como un temporizador normal', async () => {
    const { library } = build();
    const flag = new MemoryFlag();
    await seedStarterTimers(library, flag);
    const saved = await library.list();
    expect(saved.map((item) => item.name)).toEqual(['Tabata']);
    expect(saved[0]?.config).toEqual({
      kind: 'intervals',
      prepareSec: 10,
      workSec: 20,
      restSec: 10,
      rounds: 8,
      sets: 1,
      setRestSec: 0,
      cooldownSec: 0,
    });
    expect(flag.value).toBe(true);
    // Si el usuario lo borra, no vuelve a aparecer.
    await library.remove(saved[0]!.id);
    await seedStarterTimers(library, flag);
    expect(await library.list()).toHaveLength(0);
  });

  it('respeta los temporizadores que ya tenía el usuario', async () => {
    const { library } = build();
    await library.save({ name: 'Mío', config });
    await seedStarterTimers(library, new MemoryFlag());
    expect((await library.list()).map((item) => item.name)).toEqual(['Tabata', 'Mío']);
  });

  it('no falla si no se puede guardar y deja marcado el intento', async () => {
    const { library, repository } = build();
    repository.save = () => Promise.reject(new Error('lleno'));
    const flag = new MemoryFlag();
    await expect(seedStarterTimers(library, flag)).resolves.toBeUndefined();
    expect(flag.value).toBe(true);
  });
});
