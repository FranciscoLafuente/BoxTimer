import { describe, expect, it, vi } from 'vitest';
import type { WakeLockStatus } from '../../src/application/ports';
import { WakeLockController } from '../../src/infrastructure/wake-lock';
import type {
  VisibilitySource,
  WakeLockApi,
  WakeLockSentinelLike,
} from '../../src/infrastructure/wake-lock';

class FakeSentinel implements WakeLockSentinelLike {
  released = false;
  private listener: (() => void) | undefined;

  release(): Promise<void> {
    this.released = true;
    return Promise.resolve();
  }

  addEventListener(_type: 'release', listener: () => void): void {
    this.listener = listener;
  }

  /** Simula que el navegador libera el bloqueo (p. ej. al ocultar la pestaña). */
  fireRelease(): void {
    this.listener?.();
  }
}

class FakeVisibility implements VisibilitySource {
  visibilityState: DocumentVisibilityState = 'visible';
  private readonly listeners = new Set<() => void>();

  addEventListener(_type: 'visibilitychange', listener: () => void): void {
    this.listeners.add(listener);
  }

  removeEventListener(_type: 'visibilitychange', listener: () => void): void {
    this.listeners.delete(listener);
  }

  get listenerCount(): number {
    return this.listeners.size;
  }

  change(state: DocumentVisibilityState): void {
    this.visibilityState = state;
    [...this.listeners].forEach((listener) => {
      listener();
    });
  }
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function setup(): {
  controller: WakeLockController;
  sentinels: FakeSentinel[];
  visibility: FakeVisibility;
  api: WakeLockApi;
} {
  const sentinels: FakeSentinel[] = [];
  const api: WakeLockApi = {
    request: () => {
      const sentinel = new FakeSentinel();
      sentinels.push(sentinel);
      return Promise.resolve(sentinel);
    },
  };
  const visibility = new FakeVisibility();
  return { controller: new WakeLockController(api, visibility), sentinels, visibility, api };
}

describe('WakeLockController', () => {
  it('pide el bloqueo y notifica el estado activo', async () => {
    const { controller, sentinels } = setup();
    const seen: WakeLockStatus[] = [];
    controller.onChange((status) => seen.push(status));
    await controller.start();
    expect(controller.status).toBe('active');
    expect(sentinels).toHaveLength(1);
    expect(seen).toEqual(['active']);
  });

  it('lo vuelve a pedir al volver a primer plano tras ser liberado', async () => {
    const { controller, sentinels, visibility } = setup();
    await controller.start();
    sentinels[0]!.fireRelease();
    expect(controller.status).toBe('inactive');
    visibility.change('hidden');
    visibility.change('visible');
    await flush();
    expect(controller.status).toBe('active');
    expect(sentinels).toHaveLength(2);
  });

  it('no lo pide de nuevo si sigue activo', async () => {
    const { controller, sentinels, visibility } = setup();
    await controller.start();
    visibility.change('visible');
    await flush();
    expect(sentinels).toHaveLength(1);
    expect(controller.status).toBe('active');
  });

  it('pedirlo varias veces con el bloqueo activo no crea otro', async () => {
    const { controller, sentinels } = setup();
    await controller.start();
    await controller.start();
    expect(sentinels).toHaveLength(1);
  });

  it('stop libera el bloqueo y deja de escuchar la visibilidad', async () => {
    const { controller, sentinels, visibility } = setup();
    await controller.start();
    await controller.stop();
    expect(sentinels[0]!.released).toBe(true);
    expect(controller.status).toBe('inactive');
    expect(visibility.listenerCount).toBe(0);
    visibility.change('visible');
    await flush();
    expect(sentinels).toHaveLength(1);
  });

  it('informa de "unsupported" si el navegador no tiene la API', async () => {
    const controller = new WakeLockController(undefined, new FakeVisibility());
    await controller.start();
    expect(controller.status).toBe('unsupported');
  });

  it('informa de "denied" si la petición falla (p. ej. ahorro de batería)', async () => {
    const api: WakeLockApi = { request: () => Promise.reject(new Error('NotAllowedError')) };
    const controller = new WakeLockController(api, new FakeVisibility());
    await controller.start();
    expect(controller.status).toBe('denied');
  });

  it('start repetido no duplica el listener de visibilidad', async () => {
    const { controller, visibility } = setup();
    await controller.start();
    await controller.start();
    expect(visibility.listenerCount).toBe(1);
  });

  it('stop tolera que release falle', async () => {
    const api: WakeLockApi = {
      request: () =>
        Promise.resolve({
          release: () => Promise.reject(new Error('ya liberado')),
          addEventListener: vi.fn(),
        }),
    };
    const controller = new WakeLockController(api, new FakeVisibility());
    await controller.start();
    await expect(controller.stop()).resolves.toBeUndefined();
  });

  it('permite darse de baja de las notificaciones', async () => {
    const { controller } = setup();
    const listener = vi.fn();
    controller.onChange(listener)();
    await controller.start();
    expect(listener).not.toHaveBeenCalled();
  });
});
