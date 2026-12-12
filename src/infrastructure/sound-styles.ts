import type { SoundStyle } from '../application/settings';

/**
 * Sonidos sintetizados con Web Audio (sin archivos: cero peso, cero licencias y
 * compatibles con la CSP). Cada sonido es una lista de "voces" que suenan a la vez
 * o escalonadas. Funciones y datos puros: no tocan el navegador.
 */

export type Wave = 'sine' | 'square' | 'sawtooth' | 'triangle';

export interface Tone {
  readonly frequencyHz: number;
  readonly durationMs: number;
  /** Retardo desde el inicio del aviso. */
  readonly delayMs: number;
  readonly wave?: Wave;
  /** Ganancia relativa 0..1 (por defecto 1). */
  readonly gain?: number;
  /** "strike": golpe con caída exponencial (campanas). Por defecto, nota sostenida. */
  readonly envelope?: 'sustain' | 'strike';
  readonly attackMs?: number;
  /** Recorrido de frecuencia repartido a lo largo de la duración (glissando). */
  readonly glideHz?: readonly number[];
  readonly vibratoHz?: number;
  readonly vibratoDepthHz?: number;
  /** Filtro paso bajo para suavizar ondas ásperas. */
  readonly lowpassHz?: number;
}

export const tone = (frequencyHz: number, durationMs: number, delayMs = 0): Tone => ({
  frequencyHz,
  durationMs,
  delayMs,
});

/** Los tres momentos con sonido propio: empieza el trabajo, empieza un descanso, final. */
export interface SoundSet {
  readonly start: readonly Tone[];
  readonly rest: readonly Tone[];
  readonly finish: readonly Tone[];
}

const BEEP: SoundSet = {
  start: [tone(1320, 380)],
  rest: [tone(660, 320)],
  finish: [tone(660, 180), tone(880, 180, 230), tone(1320, 520, 460)],
};

/** Campana de ring: parciales inarmónicos con caída larga, como un metal golpeado. */
function ding(delayMs: number): Tone[] {
  const base = 950;
  const partials: readonly [number, number, number][] = [
    [1, 1, 1700],
    [2.32, 0.55, 1200],
    [4.25, 0.3, 800],
    [6.63, 0.15, 500],
  ];
  return partials.map(([ratio, gain, durationMs]) => ({
    ...tone(base * ratio, durationMs, delayMs),
    gain: gain * 0.55,
    envelope: 'strike' as const,
  }));
}

const BELL: SoundSet = {
  start: ding(0),
  rest: [...ding(0), ...ding(320)],
  finish: [...ding(0), ...ding(300), ...ding(600)],
};

/** Bocina de barco: graves en diente de sierra filtrados, con ataque lento. */
function blast(delayMs: number, durationMs: number): Tone[] {
  return [110, 165, 220].map((frequencyHz, index) => ({
    ...tone(frequencyHz, durationMs, delayMs),
    wave: 'sawtooth' as const,
    gain: [0.5, 0.35, 0.25][index] ?? 0.25,
    attackMs: 150,
    lowpassHz: 1100,
  }));
}

const SHIP_HORN: SoundSet = {
  start: blast(0, 1400),
  rest: blast(0, 700),
  finish: [...blast(0, 1300), ...blast(1600, 2000)],
};

/** Bocina de pabellón: dos ondas cuadradas casi iguales que "baten" y suenan ásperas. */
function buzz(delayMs: number, durationMs: number): Tone[] {
  return [
    { ...tone(330, durationMs, delayMs), wave: 'square', gain: 0.32 },
    { ...tone(337, durationMs, delayMs), wave: 'square', gain: 0.32 },
    { ...tone(660, durationMs, delayMs), wave: 'sawtooth', gain: 0.12, lowpassHz: 2500 },
  ];
}

const BUZZER: SoundSet = {
  start: buzz(0, 1100),
  rest: buzz(0, 550),
  finish: buzz(0, 2000),
};

/** Chillido de jabalí: glissando agudo con vibrato rápido; el gruñido es grave y corto. */
function squeal(delayMs: number, path: readonly number[], durationMs: number): Tone {
  return {
    ...tone(path[0] ?? 900, durationMs, delayMs),
    wave: 'sawtooth',
    gain: 0.45,
    attackMs: 25,
    glideHz: path,
    vibratoHz: 32,
    vibratoDepthHz: 90,
    lowpassHz: 3200,
  };
}

const GRUNT: Tone = {
  ...tone(200, 300),
  wave: 'sawtooth',
  gain: 0.6,
  attackMs: 15,
  glideHz: [210, 260, 150],
  vibratoHz: 24,
  vibratoDepthHz: 35,
  lowpassHz: 900,
};

const BOAR: SoundSet = {
  start: [squeal(0, [700, 1500, 1900, 1400, 950], 600)],
  rest: [GRUNT, { ...GRUNT, delayMs: 360 }],
  finish: [
    squeal(0, [650, 1400, 1800, 1200], 500),
    squeal(560, [800, 1700, 2100, 1500, 1000], 650),
    squeal(1300, [700, 1600, 2000, 1700, 1100, 800], 900),
  ],
};

export const SOUND_SETS: Record<SoundStyle, SoundSet> = {
  beep: BEEP,
  bell: BELL,
  shipHorn: SHIP_HORN,
  buzzer: BUZZER,
  boar: BOAR,
};
