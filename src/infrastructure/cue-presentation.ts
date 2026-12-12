import type { SoundStyle } from '../application/settings';
import type { Cue } from '../domain/cues';
import type { MessageKey, Translate } from '../i18n';
import { SOUND_SETS, tone } from './sound-styles';
import type { Tone } from './sound-styles';

export type { Tone } from './sound-styles';

/** Cómo se presenta cada aviso: tonos, vibración y texto hablado. Funciones puras. */

/** La cuenta atrás y la preparación siempre usan pitidos cortos, sea cual sea el estilo. */
const TICK = [tone(880, 120)];
const START_PREPARE = [tone(990, 160)];

export function tonesFor(cue: Cue, style: SoundStyle = 'beep'): readonly Tone[] {
  const sounds = SOUND_SETS[style];
  switch (cue.type) {
    case 'countdownTick':
      return TICK;
    case 'finish':
      return sounds.finish;
    case 'phaseStart':
      switch (cue.phase.kind) {
        case 'work':
        case 'timer':
          return sounds.start;
        case 'prepare':
          return START_PREPARE;
        default:
          return sounds.rest;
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
