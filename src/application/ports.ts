import type { Cue } from '../domain/cues';
import type { SavedTimer } from '../domain/types';
import type { Settings } from './settings';

/**
 * Puertos: contratos mínimos que la capa de aplicación necesita del exterior.
 * Cada interfaz es pequeña y específica (Interface Segregation) y la infraestructura
 * las implementa (Dependency Inversion).
 */

/** Reloj de pared en milisegundos. Se usa la hora real para seguir contando si el móvil duerme. */
export interface Clock {
  now(): number;
}

/** Ejecuta una tarea periódica; devuelve la función que la cancela. */
export interface Scheduler {
  every(intervalMs: number, task: () => void): () => void;
}

/** Destino de los avisos (sonido, voz, vibración…). */
export interface CueSink {
  play(cue: Cue): void;
}

export interface TimerRepository {
  list(): Promise<readonly SavedTimer[]>;
  save(timers: readonly SavedTimer[]): Promise<void>;
}

/** Recuerda que ya se ofrecieron los temporizadores iniciales (para no recrearlos si se borran). */
export interface StarterFlag {
  isSet(): boolean;
  set(): void;
}

export interface SettingsRepository {
  load(): Promise<Settings>;
  save(settings: Settings): Promise<void>;
}

export type IdGenerator = () => string;

export type WakeLockStatus = 'inactive' | 'active' | 'unsupported' | 'denied';

/** Mantiene la pantalla encendida mientras la app está en primer plano. */
export interface ScreenAwake {
  readonly status: WakeLockStatus;
  start(): Promise<void>;
  stop(): Promise<void>;
  onChange(listener: (status: WakeLockStatus) => void): () => void;
}
