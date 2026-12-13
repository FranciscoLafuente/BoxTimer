import type { SoundStyle } from '../application/settings';
import type { Cue } from '../domain/cues';
import type { MessageKey, Translate } from '../i18n';
import { FALLBACK_TONES, PREPARE, SAMPLE_PLANS, TICK, sampleNameFor } from './sound-styles';
import type { SamplePlan, SoundMoment, Tone } from './sound-styles';

export type { Tone } from './sound-styles';

/** Cómo se presenta cada aviso: sonido, vibración y texto hablado. Funciones puras. */

/** Qué debe sonar: la grabación del estilo (si la hay) o, si no, los pitidos. */
export interface Sound {
  /** Nombre de la grabación (`sounds/<name>.mp3`); null = solo pitidos. */
  readonly sample: { readonly name: string; readonly plan: SamplePlan } | null;
  /** Pitidos: son el sonido en sí (cuenta atrás) o el respaldo de la grabación. */
  readonly tones: readonly Tone[];
}

const beeps = (tones: readonly Tone[]): Sound => ({ sample: null, tones });

function recorded(moment: SoundMoment, style: SoundStyle): Sound {
  return {
    sample: { name: sampleNameFor(style), plan: SAMPLE_PLANS[moment] },
    tones: FALLBACK_TONES[moment],
  };
}

/** La cuenta atrás y la preparación siempre usan pitidos cortos, sea cual sea el estilo. */
export function soundFor(cue: Cue, style: SoundStyle): Sound {
  switch (cue.type) {
    case 'countdownTick':
      return beeps(TICK);
    case 'finish':
      return recorded('finish', style);
    case 'phaseStart':
      switch (cue.phase.kind) {
        case 'work':
        case 'timer':
          return recorded('start', style);
        case 'prepare':
          return beeps(PREPARE);
        default:
          return recorded('rest', style);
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
