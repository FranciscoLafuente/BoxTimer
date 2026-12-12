import type { Tone } from './cue-presentation';

export interface ToneOutput {
  unlock(): void;
  play(tones: readonly Tone[], volume: number): void;
}

/** Intervalo de tiempo (segundos del AudioContext) en que suena una voz. */
interface Span {
  readonly begin: number;
  readonly end: number;
}

const ATTACK_SECONDS = 0.01;
const STRIKE_SECONDS = 0.004;
const RELEASE_SECONDS = 0.06;
/** Una rampa exponencial no puede llegar a 0: se apaga hasta un nivel inaudible. */
const SILENCE = 0.0001;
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
    oscillator.type = item.wave ?? 'sine';
    const span: Span = { begin, end };
    this.setFrequency(oscillator.frequency, item, span);
    this.applyEnvelope(gain.gain, item, span, MAX_GAIN * volume * (item.gain ?? 1));
    let output: AudioNode = oscillator;
    if (item.lowpassHz !== undefined) {
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = item.lowpassHz;
      output = output.connect(filter);
    }
    output.connect(gain).connect(context.destination);
    this.addVibrato(context, oscillator, item, span);
    oscillator.start(begin);
    oscillator.stop(end + 0.02);
  }

  private setFrequency(param: AudioParam, item: Tone, { begin, end }: Span): void {
    const path = item.glideHz ?? [];
    if (path.length < 2) {
      param.value = item.frequencyHz;
      return;
    }
    const step = (end - begin) / (path.length - 1);
    path.forEach((hz, index) => {
      if (index === 0) {
        param.setValueAtTime(hz, begin);
      } else {
        param.linearRampToValueAtTime(hz, begin + step * index);
      }
    });
  }

  private applyEnvelope(param: AudioParam, item: Tone, { begin, end }: Span, peak: number): void {
    param.setValueAtTime(0, begin);
    if (item.envelope === 'strike') {
      // Golpe seco y caída exponencial, como un metal que vibra hasta apagarse.
      param.linearRampToValueAtTime(peak, begin + STRIKE_SECONDS);
      param.exponentialRampToValueAtTime(SILENCE, end);
      return;
    }
    const attack = Math.max(ATTACK_SECONDS, (item.attackMs ?? 0) / 1000);
    param.linearRampToValueAtTime(peak, begin + attack);
    if (end - RELEASE_SECONDS > begin + attack) {
      param.setValueAtTime(peak, end - RELEASE_SECONDS);
    }
    param.linearRampToValueAtTime(0, end);
  }

  private addVibrato(
    context: AudioContext,
    oscillator: OscillatorNode,
    item: Tone,
    { begin, end }: Span,
  ): void {
    if (item.vibratoHz === undefined || item.vibratoDepthHz === undefined) {
      return;
    }
    const lfo = context.createOscillator();
    const depth = context.createGain();
    lfo.frequency.value = item.vibratoHz;
    depth.gain.value = item.vibratoDepthHz;
    lfo.connect(depth).connect(oscillator.frequency);
    lfo.start(begin);
    lfo.stop(end + 0.02);
  }
}
