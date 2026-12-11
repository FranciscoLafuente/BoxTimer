import type { Cue } from '../domain/cues';
import type { MessageKey, Translate } from '../i18n';

/** Cómo se presenta cada aviso: tonos, vibración y texto hablado. Funciones puras. */

export interface Tone {
  readonly frequencyHz: number;
  readonly durationMs: number;
  /** Retardo desde el inicio del aviso. */
  readonly delayMs: number;
}

const tone = (frequencyHz: number, durationMs: number, delayMs = 0): Tone => ({
  frequencyHz,
  durationMs,
  delayMs,
});

const TICK = [tone(880, 120)];
const START_ACTIVE = [tone(1320, 380)];
const START_REST = [tone(660, 320)];
const START_PREPARE = [tone(990, 160)];
const FINISH = [tone(660, 180), tone(880, 180, 230), tone(1320, 520, 460)];

export function tonesFor(cue: Cue): readonly Tone[] {
  switch (cue.type) {
    case 'countdownTick':
      return TICK;
    case 'finish':
      return FINISH;
    case 'phaseStart':
      switch (cue.phase.kind) {
        case 'work':
        case 'timer':
          return START_ACTIVE;
        case 'prepare':
          return START_PREPARE;
        default:
          return START_REST;
      }
  }
}

export function vibrationFor(cue: Cue): readonly number[] {
  switch (cue.type) {
    case 'countdownTick':
      return [40];
    case 'finish':
      return [300, 100, 300, 100, 500];
    case 'phaseStart':
      return cue.phase.kind === 'work' || cue.phase.kind === 'timer' ? [250] : [120, 60, 120];
  }
}

/** Texto a pronunciar; null = no se pronuncia nada (los pitidos de cuenta atrás son solo sonido). */
export function spokenTextFor(cue: Cue, translate: Translate): string | null {
  switch (cue.type) {
    case 'countdownTick':
      return null;
    case 'finish':
      return translate('voice.finish');
    case 'phaseStart': {
      const { kind, round } = cue.phase;
      if (kind === 'work' && round > 0) {
        return translate('voice.round', { round });
      }
      return translate(`voice.${kind}` satisfies MessageKey);
    }
  }
}
