import type { SoundStyle } from '../application/settings';

/**
 * Catálogo de sonidos. Los de trabajo, descanso y final son grabaciones reales
 * (`public/sounds/<estilo>.mp3`, ver docs/SONIDOS.md); los pitidos sintéticos solo se usan
 * para la cuenta atrás y como respaldo si el archivo no carga. Datos puros.
 */

export interface Tone {
  readonly frequencyHz: number;
  readonly durationMs: number;
  /** Retardo desde el inicio del aviso. */
  readonly delayMs: number;
}

export const tone = (frequencyHz: number, durationMs: number, delayMs = 0): Tone => ({
  frequencyHz,
  durationMs,
  delayMs,
});

/** Los momentos en que suena la grabación del estilo elegido. */
export type SoundMoment = 'start' | 'rest' | 'finish';

/** Cómo se emite la grabación: duración máxima (null = entera) y número de repeticiones. */
export interface SamplePlan {
  readonly maxSeconds: number | null;
  readonly repeats: number;
}

export const SAMPLE_PLANS: Readonly<Record<SoundMoment, SamplePlan>> = {
  start: { maxSeconds: null, repeats: 1 },
  /** Aviso corto: solo el arranque del sonido. */
  rest: { maxSeconds: 0.7, repeats: 1 },
  finish: { maxSeconds: null, repeats: 2 },
};

/** Pitidos de respaldo (cuando falta la grabación) por momento. */
export const FALLBACK_TONES: Readonly<Record<SoundMoment, readonly Tone[]>> = {
  start: [tone(1320, 380)],
  rest: [tone(660, 320)],
  finish: [tone(660, 180), tone(880, 180, 230), tone(1320, 520, 460)],
};

export const TICK: readonly Tone[] = [tone(880, 120)];
export const PREPARE: readonly Tone[] = [tone(990, 160)];

/** Nombre de archivo (sin extensión) de cada estilo; coincide con la clave del estilo. */
export const sampleNameFor = (style: SoundStyle): string => style;
