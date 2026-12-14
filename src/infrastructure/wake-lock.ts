import type { ScreenAwake, WakeLockStatus } from '../application/ports';

export interface WakeLockSentinelLike {
  release(): Promise<void>;
  addEventListener(type: 'release', listener: () => void): void;
}

export interface WakeLockApi {
  request(type: 'screen'): Promise<WakeLockSentinelLike>;
}

export interface VisibilitySource {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

type StatusListener = (status: WakeLockStatus) => void;

/**
 * Mantiene la pantalla encendida con la Screen Wake Lock API: la app la pide al abrirse y la
 * conserva mientras esté en primer plano (no solo durante un entrenamiento).
 * El navegador libera el bloqueo al ocultarse la página, así que se vuelve a pedir
 * al volver a primer plano.
 * Requiere iOS/iPadOS 16.4+ (también en la PWA instalada) o Android con Chrome.
 */
export class WakeLockController implements ScreenAwake {
  private current: WakeLockStatus = 'inactive';
  private wanted = false;
  private sentinel: WakeLockSentinelLike | null = null;
  private readonly listeners = new Set<StatusListener>();

  constructor(
    private readonly api: WakeLockApi | undefined,
    private readonly visibility: VisibilitySource,
  ) {}

  private readonly handleVisibility = (): void => {
    if (this.wanted && this.visibility.visibilityState === 'visible' && this.current !== 'active') {
      void this.acquire();
    }
  };

  get status(): WakeLockStatus {
    return this.current;
  }

  async start(): Promise<void> {
    if (!this.wanted) {
      this.wanted = true;
      this.visibility.addEventListener('visibilitychange', this.handleVisibility);
    }
    await this.acquire();
  }

  async stop(): Promise<void> {
    this.wanted = false;
    this.visibility.removeEventListener('visibilitychange', this.handleVisibility);
    const sentinel = this.sentinel;
    this.sentinel = null;
    this.setStatus('inactive');
    try {
      await sentinel?.release();
    } catch {
      // Ya liberado por el navegador: nada que hacer.
    }
  }

  onChange(listener: StatusListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async acquire(): Promise<void> {
    if (this.sentinel !== null) {
      return;
    }
    if (this.api === undefined) {
      this.setStatus('unsupported');
      return;
    }
    try {
      const sentinel = await this.api.request('screen');
      this.sentinel = sentinel;
      sentinel.addEventListener('release', () => {
        if (this.sentinel === sentinel) {
          this.sentinel = null;
          this.setStatus('inactive');
        }
      });
      this.setStatus('active');
    } catch {
      this.setStatus('denied');
    }
  }

  private setStatus(status: WakeLockStatus): void {
    if (status === this.current) {
      return;
    }
    this.current = status;
    this.listeners.forEach((listener) => {
      listener(status);
    });
  }
}

/** Crea el controlador con las APIs reales del navegador. */
export function createBrowserWakeLock(): WakeLockController {
  const api = 'wakeLock' in navigator ? navigator.wakeLock : undefined;
  return new WakeLockController(api, document);
}
