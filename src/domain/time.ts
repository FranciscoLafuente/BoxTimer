export const MS_PER_SECOND = 1000;
export const SECONDS_PER_MINUTE = 60;

export function secondsToMs(seconds: number): number {
  return seconds * MS_PER_SECOND;
}

export type Rounding = 'floor' | 'ceil';

/**
 * Formatea milisegundos como m:ss (o h:mm:ss a partir de una hora).
 * Las cuentas atrás se redondean hacia arriba (0,4 s restantes se ve como 0:01)
 * y los cronómetros hacia abajo.
 */
export function formatClock(ms: number, rounding: Rounding = 'floor'): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds =
    rounding === 'ceil' ? Math.ceil(safeMs / MS_PER_SECOND) : Math.floor(safeMs / MS_PER_SECOND);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours)}:${String(minutes).padStart(2, '0')}:${ss}`;
  }
  return `${String(minutes)}:${ss}`;
}

/** Formatea segundos de configuración como m:ss. */
export function formatSeconds(seconds: number): string {
  return formatClock(secondsToMs(seconds));
}

export function splitMinutesSeconds(totalSeconds: number): { minutes: number; seconds: number } {
  return {
    minutes: Math.floor(totalSeconds / SECONDS_PER_MINUTE),
    seconds: totalSeconds % SECONDS_PER_MINUTE,
  };
}
