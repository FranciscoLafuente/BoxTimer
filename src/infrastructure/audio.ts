import type { Sound, Tone } from './cue-presentation';
import type { SamplePlan } from './sound-styles';

export interface SoundOutput {
  /** Dentro de un gesto del usuario. `preload`: grabaciones a ir cargando ya. */
  unlock(preload?: readonly string[]): void;
  play(sound: Sound, volume: number): void;
}

export interface WebAudioOptions {
  /** Ruta base de la app (`import.meta.env.BASE_URL`); las grabaciones viven en `<base>sounds/`. */
  readonly baseUrl: string;
  readonly fetchFn?: typeof fetch;
}

const ATTACK_SECONDS = 0.01;
const FADE_SECONDS = 0.08;
const GAP_SECONDS = 0.15;
/** Ganancia máxima de los pitidos sintéticos, para evitar saturación en altavoces de móvil. */
const MAX_GAIN = 0.6;
interface Sample {
  readonly name: string;
  readonly plan: SamplePlan;
}

/**
 * Reproduce los avisos con Web Audio: grabaciones mp3 (`sounds/<nombre>.mp3`) y, para la cuenta
 * atrás o si una grabación no carga, pitidos sintéticos. La app nunca queda muda.
 * Los navegadores móviles exigen crear/reanudar el contexto dentro de un gesto del usuario,
 * por eso `unlock()` se llama al pulsar «Empezar».
 */
export class WebAudioSounds implements SoundOutput {
  private context: AudioContext | null = null;
  /** Ausente = sin intentar; null = no disponible (se usan los pitidos de respaldo). */
  private readonly buffers = new Map<string, AudioBuffer | null>();
  private readonly loading = new Map<string, Promise<void>>();

  constructor(private readonly options: WebAudioOptions) {}

  unlock(preload: readonly string[] = []): void {
    const context = this.ensureContext();
    if (context === null) {
      return;
    }
    this.resume(context);
    preload.forEach((name) => {
      void this.load(context, name);
    });
  }

  play(sound: Sound, volume: number): void {
    const context = this.ensureContext();
    if (context === null || volume <= 0) {
      return;
    }
    this.resume(context);
    const { sample } = sound;
    if (sample === null) {
      this.playTones(context, sound.tones, volume);
      return;
    }
    if (this.buffers.has(sample.name)) {
      this.playLoaded(context, sound, sample, volume);
      return;
    }
    // Primera vez: se carga y suena en cuanto esté (unas decenas de ms; luego queda en memoria).
    void this.load(context, sample.name).then(() => {
      this.playLoaded(context, sound, sample, volume);
    });
  }

  private ensureContext(): AudioContext | null {
    if (this.context === null && typeof AudioContext !== 'undefined') {
      this.context = new AudioContext();
    }
    return this.context;
  }

  private resume(context: AudioContext): void {
    if (context.state === 'suspended') {
      void context.resume();
    }
  }

  private load(context: AudioContext, name: string): Promise<void> {
    const existing = this.loading.get(name);
    if (existing !== undefined) {
      return existing;
    }
    const task = this.fetchBuffer(context, name).then((buffer) => {
      this.buffers.set(name, buffer);
    });
    this.loading.set(name, task);
    return task;
  }

  private async fetchBuffer(context: AudioContext, name: string): Promise<AudioBuffer | null> {
    const fetchFn = this.options.fetchFn ?? fetch;
    try {
      const response = await fetchFn(`${this.options.baseUrl}sounds/${name}.mp3`);
      if (!response.ok) {
        return null;
      }
      return await context.decodeAudioData(await response.arrayBuffer());
    } catch {
      // Archivo ausente, página de respaldo en vez del mp3 o formato no soportado.
      return null;
    }
  }

  private playLoaded(context: AudioContext, sound: Sound, sample: Sample, volume: number): void {
    const buffer = this.buffers.get(sample.name) ?? null;
    if (buffer === null) {
      this.playTones(context, sound.tones, volume);
      return;
    }
    const seconds = Math.min(buffer.duration, sample.plan.maxSeconds ?? buffer.duration);
    for (let repeat = 0; repeat < sample.plan.repeats; repeat += 1) {
      this.playBuffer(context, buffer, {
        at: context.currentTime + repeat * (seconds + GAP_SECONDS),
        seconds,
        volume,
        fade: seconds < buffer.duration,
      });
    }
  }

  private playBuffer(
    context: AudioContext,
    buffer: AudioBuffer,
    { at, seconds, volume, fade }: { at: number; seconds: number; volume: number; fade: boolean },
  ): void {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    gain.gain.setValueAtTime(volume, at);
    if (fade) {
      // Se corta la grabación: se apaga con una rampa para evitar un chasquido.
      gain.gain.setValueAtTime(volume, at + seconds - FADE_SECONDS);
      gain.gain.linearRampToValueAtTime(0, at + seconds);
    }
    source.connect(gain).connect(context.destination);
    source.start(at, 0, seconds);
  }

  private playTones(context: AudioContext, tones: readonly Tone[], volume: number): void {
    const start = context.currentTime;
    tones.forEach((item) => {
      this.scheduleTone(context, item, start, volume);
    });
  }

  private scheduleTone(context: AudioContext, item: Tone, now: number, volume: number): void {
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
