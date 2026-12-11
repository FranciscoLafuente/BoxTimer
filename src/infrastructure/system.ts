import type { Clock, IdGenerator, Scheduler } from '../application/ports';

/** Reloj de pared: sigue avanzando aunque el dispositivo duerma (a diferencia de performance.now). */
export const systemClock: Clock = { now: () => Date.now() };

export const intervalScheduler: Scheduler = {
  every(intervalMs, task) {
    const handle = setInterval(task, intervalMs);
    return () => {
      clearInterval(handle);
    };
  },
};

/** UUID criptográficamente seguro (disponible en contextos seguros: HTTPS o localhost). */
export const randomId: IdGenerator = () => crypto.randomUUID();
