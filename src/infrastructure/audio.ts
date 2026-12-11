import type { Tone } from './cue-presentation';

export interface ToneOutput {
  unlock(): void;
  play(tones: readonly Tone[], volume: number): void;
}

const ATTACK_SECONDS = 0.01;
/** Ganancia máxima para evitar saturación en altavoces de móvil. */
const MAX_GAIN = 0.6;

/**
 * Genera pitidos con Web Audio (sin archivos de audio: cero peso y cero licencias).
 * Los navegadores móviles exigen crear/reanudar el contexto dentro de un gesto del
 * usuario, por eso `unlock()` se llama al pulsar "Empezar".
 */
export class WebAudioBeeper implements ToneOutput {
  private context: AudioContext | null = null;

  unlock(): void {
    const context = this.ensureContext();
    if (context?.state === 'suspended') {
      void context.resume();
    }
  }

  play(tones: readonly Tone[], volume: number): void {
    const context = this.ensureContext();
    if (context === null || volume <= 0) {
      return;
    }
    if (context.state === 'suspended') {
      void context.resume();
    }
    const start = context.currentTime;
    tones.forEach((item) => {
      this.schedule(context, item, start, volume);
    });
  }

  private ensureContext(): AudioContext | null {
    if (this.context === null && typeof AudioContext !== 'undefined') {
      this.context = new AudioContext();
    }
    return this.context;
  }

  private schedule(context: AudioContext, item: Tone, now: number, volume: number): void {
    const begin = now + item.delayMs / 1000;
    const end = begin + item.durationMs / 1000;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = item.frequencyHz;
    gain.gain.setValueAtTime(0, begin);
    gain.gain.linearRampToValueAtTime(MAX_GAIN * volume, begin + ATTACK_SECONDS);
    gain.gain.linearRampToValueAtTime(0, end);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(begin);
    oscillator.stop(end + 0.02);
  }
}
