import { DEFAULT_SETTINGS, parseSettings } from '../application/settings';
import type { Settings } from '../application/settings';
import type { SettingsRepository, StarterFlag, TimerRepository } from '../application/ports';
import type { SavedTimer } from '../domain/types';
import { parseSavedTimer } from '../domain/validation';

/** Subconjunto de la API Storage que necesitamos (permite sustituirla en tests). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class StorageUnavailableError extends Error {
  constructor(options?: ErrorOptions) {
    super('El almacenamiento del navegador no está disponible.', options);
    this.name = 'StorageUnavailableError';
  }
}

const SCHEMA_VERSION = 1;
const TIMERS_KEY = 'boxtimer:v1:timers';
const SETTINGS_KEY = 'boxtimer:v1:settings';
const STARTER_KEY = 'boxtimer:v1:starter';
/** Tope defensivo antes de hacer JSON.parse de datos que podrían haber sido manipulados. */
const MAX_RAW_LENGTH = 1_000_000;

/** Lee y parsea un JSON del almacenamiento; ante cualquier problema devuelve undefined. */
function readJson(store: KeyValueStore, key: string): unknown {
  try {
    const raw = store.getItem(key);
    if (raw === null || raw.length > MAX_RAW_LENGTH) {
      return undefined;
    }
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function writeJson(store: KeyValueStore, key: string, value: unknown): void {
  try {
    store.setItem(key, JSON.stringify(value));
  } catch (cause) {
    throw new StorageUnavailableError({ cause });
  }
}

/** Ejecuta una acción síncrona que puede fallar y la expone como promesa. */
function attempt(action: () => void): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      action();
      resolve();
    } catch (error) {
      reject(error instanceof Error ? error : new StorageUnavailableError());
    }
  });
}

function envelopeField(data: unknown, field: string): unknown {
  const isEnvelope =
    typeof data === 'object' &&
    data !== null &&
    Object.hasOwn(data, 'version') &&
    (data as Record<string, unknown>)['version'] === SCHEMA_VERSION &&
    Object.hasOwn(data, field);
  return isEnvelope ? (data as Record<string, unknown>)[field] : undefined;
}

export class LocalStorageTimerRepository implements TimerRepository {
  constructor(private readonly store: KeyValueStore) {}

  /** Descarta en silencio las entradas dañadas o manipuladas: la app sigue funcionando. */
  list(): Promise<readonly SavedTimer[]> {
    const items = envelopeField(readJson(this.store, TIMERS_KEY), 'timers');
    const timers: SavedTimer[] = [];
    for (const item of Array.isArray(items) ? (items as unknown[]) : []) {
      const parsed = parseSavedTimer(item);
      if (parsed.ok) {
        timers.push(parsed.value);
      }
    }
    return Promise.resolve(timers);
  }

  save(timers: readonly SavedTimer[]): Promise<void> {
    return attempt(() => {
      writeJson(this.store, TIMERS_KEY, { version: SCHEMA_VERSION, timers });
    });
  }
}

export class LocalStorageSettingsRepository implements SettingsRepository {
  constructor(private readonly store: KeyValueStore) {}

  load(): Promise<Settings> {
    const data = envelopeField(readJson(this.store, SETTINGS_KEY), 'settings');
    return Promise.resolve(data === undefined ? DEFAULT_SETTINGS : parseSettings(data));
  }

  save(settings: Settings): Promise<void> {
    return attempt(() => {
      writeJson(this.store, SETTINGS_KEY, { version: SCHEMA_VERSION, settings });
    });
  }
}

export class LocalStorageStarterFlag implements StarterFlag {
  constructor(private readonly store: KeyValueStore) {}

  isSet(): boolean {
    try {
      return this.store.getItem(STARTER_KEY) !== null;
    } catch {
      return true;
    }
  }

  set(): void {
    try {
      this.store.setItem(STARTER_KEY, '1');
    } catch {
      // Sin almacenamiento tampoco se guardaron los temporizadores: nada que recordar.
    }
  }
}

/** Devuelve localStorage si es utilizable (puede lanzar en modo privado o con cookies bloqueadas). */
export function getBrowserStorage(): KeyValueStore {
  try {
    const probe = '__boxtimer_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return createMemoryStore();
  }
}

/** Respaldo en memoria: la app funciona, pero sin persistencia entre sesiones. */
export function createMemoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}
