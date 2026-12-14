import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../src/application/settings';
import { PRESETS } from '../helpers/presets';
import type { SavedTimer } from '../../src/domain/types';
import {
  LocalStorageSettingsRepository,
  LocalStorageStarterFlag,
  LocalStorageTimerRepository,
  StorageUnavailableError,
  createMemoryStore,
} from '../../src/infrastructure/storage';
import type { KeyValueStore } from '../../src/infrastructure/storage';

const timer: SavedTimer = { id: 'id-1', name: 'WOD', config: PRESETS[0]!.config, updatedAt: 5 };
const TIMERS_KEY = 'boxtimer:v1:timers';

describe('LocalStorageTimerRepository', () => {
  it('guarda y recupera (ida y vuelta)', async () => {
    const repository = new LocalStorageTimerRepository(createMemoryStore());
    await repository.save([timer]);
    expect(await repository.list()).toEqual([timer]);
  });

  it('sin datos devuelve una lista vacía', async () => {
    expect(await new LocalStorageTimerRepository(createMemoryStore()).list()).toEqual([]);
  });

  it.each([
    ['JSON corrupto', '{no es json'],
    ['sin envoltorio', '[]'],
    ['versión desconocida', JSON.stringify({ version: 99, timers: [timer] })],
    ['timers no es lista', JSON.stringify({ version: 1, timers: 'x' })],
  ])('tolera %s sin lanzar', async (_name, raw) => {
    const store = createMemoryStore();
    store.setItem(TIMERS_KEY, raw);
    expect(await new LocalStorageTimerRepository(store).list()).toEqual([]);
  });

  it('descarta solo las entradas manipuladas y conserva las válidas', async () => {
    const store = createMemoryStore();
    const tampered = { ...timer, id: 'x', config: { ...timer.config, rounds: 1e9 } };
    const polluted: unknown = JSON.parse(
      '{"id":"y","name":"n","updatedAt":1,"config":{"kind":"x"},"__proto__":{"a":1}}',
    );
    store.setItem(
      TIMERS_KEY,
      JSON.stringify({ version: 1, timers: [timer, tampered, polluted, 7, null] }),
    );
    expect(await new LocalStorageTimerRepository(store).list()).toEqual([timer]);
  });

  it('ignora datos desproporcionadamente grandes', async () => {
    const store = createMemoryStore();
    store.setItem(TIMERS_KEY, ' '.repeat(1_000_001));
    expect(await new LocalStorageTimerRepository(store).list()).toEqual([]);
  });

  it('traduce los errores de escritura (cuota, modo privado) a StorageUnavailableError', async () => {
    const failing: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('quota', 'QuotaExceededError');
      },
    };
    await expect(new LocalStorageTimerRepository(failing).save([timer])).rejects.toBeInstanceOf(
      StorageUnavailableError,
    );
  });

  it('tolera que getItem lance', async () => {
    const failing: KeyValueStore = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => undefined,
    };
    expect(await new LocalStorageTimerRepository(failing).list()).toEqual([]);
  });
});

describe('LocalStorageSettingsRepository', () => {
  it('devuelve los valores por defecto si no hay nada guardado', async () => {
    expect(await new LocalStorageSettingsRepository(createMemoryStore()).load()).toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it('guarda, recupera y repara valores inválidos', async () => {
    const store = createMemoryStore();
    const repository = new LocalStorageSettingsRepository(store);
    await repository.save({ ...DEFAULT_SETTINGS, volume: 10, voice: true });
    expect(await repository.load()).toMatchObject({ volume: 10, voice: true });
    store.setItem(
      'boxtimer:v1:settings',
      JSON.stringify({ version: 1, settings: { volume: 'x', theme: 'neon' } }),
    );
    expect(await repository.load()).toEqual(DEFAULT_SETTINGS);
  });

  it('propaga el fallo de escritura', async () => {
    const failing: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('lleno');
      },
    };
    await expect(
      new LocalStorageSettingsRepository(failing).save(DEFAULT_SETTINGS),
    ).rejects.toBeInstanceOf(StorageUnavailableError);
  });
});

describe('LocalStorageStarterFlag', () => {
  it('recuerda que los iniciales ya se ofrecieron', () => {
    const store = createMemoryStore();
    expect(new LocalStorageStarterFlag(store).isSet()).toBe(false);
    new LocalStorageStarterFlag(store).set();
    expect(new LocalStorageStarterFlag(store).isSet()).toBe(true);
  });

  it('sin almacenamiento utilizable no vuelve a intentarlo ni lanza', () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {
        throw new Error('bloqueado');
      },
    };
    const flag = new LocalStorageStarterFlag(broken);
    expect(flag.isSet()).toBe(true);
    expect(() => {
      flag.set();
    }).not.toThrow();
  });
});
