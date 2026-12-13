import type { CueSink } from '../application/ports';
import type { Settings } from '../application/settings';
import type { Cue } from '../domain/cues';
import type { Locale, Translate } from '../i18n';
import type { SoundOutput } from './audio';
import { soundFor, spokenTextFor, vibrationFor } from './cue-presentation';
import { sampleNameFor } from './sound-styles';

export interface SpeechOutput {
  prime(): void;
  speak(text: string, locale: Locale): void;
}

export interface VibrationOutput {
  vibrate(pattern: readonly number[]): void;
}

export class BrowserSpeech implements SpeechOutput {
  /** Algunos navegadores solo permiten hablar tras un gesto: se "calienta" con un texto vacío. */
  prime(): void {
    this.utter('', 'es', 0);
  }

  speak(text: string, locale: Locale): void {
    this.utter(text, locale, 1);
  }

  private utter(text: string, locale: Locale, volume: number): void {
    if (typeof speechSynthesis === 'undefined') {
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale;
    utterance.volume = volume;
    speechSynthesis.cancel();
    speechSynthesis.speak(utterance);
  }
}

export class BrowserVibration implements VibrationOutput {
  vibrate(pattern: readonly number[]): void {
    // iOS Safari no implementa la Vibration API: se ignora sin error.
    if ('vibrate' in navigator) {
      navigator.vibrate([...pattern]);
    }
  }
}

export interface DeviceCueDeps {
  readonly sounds: SoundOutput;
  readonly speech: SpeechOutput;
  readonly vibration: VibrationOutput;
  readonly settings: () => Settings;
  readonly translate: Translate;
  readonly locale: () => Locale;
}

/** Compone sonido, voz y vibración respetando los ajustes vigentes en cada aviso. */
export class DeviceCuePlayer implements CueSink {
  constructor(private readonly deps: DeviceCueDeps) {}

  /** Debe llamarse dentro de un gesto del usuario (p. ej. el botón "Empezar"). */
  unlock(): void {
    this.deps.sounds.unlock([sampleNameFor(this.deps.settings().soundStyle)]);
    if (this.deps.settings().voice) {
      this.deps.speech.prime();
    }
  }

  play(cue: Cue): void {
    const settings = this.deps.settings();
    if (settings.sound) {
      this.deps.sounds.play(soundFor(cue, settings.soundStyle), settings.volume / 100);
    }
    if (settings.vibration) {
      this.deps.vibration.vibrate(vibrationFor(cue));
    }
    const text = settings.voice ? spokenTextFor(cue, this.deps.translate) : null;
    if (text !== null) {
      this.deps.speech.speak(text, this.deps.locale());
    }
  }
}
