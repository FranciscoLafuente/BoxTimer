import type { Locale } from '../i18n/locales';
import type { SettingsRepository } from './ports';

export type ThemePreference = 'auto' | 'dark' | 'light';
export type LanguagePreference = 'auto' | Locale;
export type SoundStyle = 'horn' | 'shipHorn' | 'boxingBell' | 'pig' | 'scream';

export const SOUND_STYLES: readonly SoundStyle[] = [
  'horn',
  'shipHorn',
  'boxingBell',
  'pig',
  'scream',
];

export interface Settings {
  readonly sound: boolean;
  /** Sonido de inicio de fase y de final (los pitidos de cuenta atrás no cambian). */
  readonly soundStyle: SoundStyle;
  /** Volumen 0..100. */
  readonly volume: number;
  readonly voice: boolean;
  readonly vibration: boolean;
  /** Segundos finales con pitido de cuenta atrás (0 = desactivado). */
  readonly countdownSeconds: number;
  readonly theme: ThemePreference;
  readonly language: LanguagePreference;
}

export const DEFAULT_SETTINGS: Settings = {
  sound: true,
  soundStyle: 'horn',
  volume: 80,
  voice: false,
  vibration: true,
  countdownSeconds: 3,
  theme: 'auto',
  language: 'auto',
};

const THEMES: readonly ThemePreference[] = ['auto', 'dark', 'light'];
const LANGUAGES: readonly LanguagePreference[] = ['auto', 'es', 'en'];

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function intInRange(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
    ? value
    : fallback;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((candidate) => candidate === value) ?? fallback;
}

/** Tolerante: cada campo inválido o ausente recupera su valor por defecto. */
export function parseSettings(input: unknown): Settings {
  const source =
    typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  const read = (key: string): unknown => (Object.hasOwn(source, key) ? source[key] : undefined);
  const d = DEFAULT_SETTINGS;
  return {
    sound: boolOr(read('sound'), d.sound),
    soundStyle: oneOf(read('soundStyle'), SOUND_STYLES, d.soundStyle),
    volume: intInRange(read('volume'), 0, 100, d.volume),
    voice: boolOr(read('voice'), d.voice),
    vibration: boolOr(read('vibration'), d.vibration),
    countdownSeconds: intInRange(read('countdownSeconds'), 0, 10, d.countdownSeconds),
    theme: oneOf(read('theme'), THEMES, d.theme),
    language: oneOf(read('language'), LANGUAGES, d.language),
  };
}

type Listener = (settings: Settings) => void;

/** Estado de ajustes en memoria con persistencia y notificación de cambios. */
export class SettingsStore {
  private current: Settings = DEFAULT_SETTINGS;
  private readonly listeners = new Set<Listener>();

  constructor(private readonly repository: SettingsRepository) {}

  get value(): Settings {
    return this.current;
  }

  async load(): Promise<Settings> {
    this.current = await this.repository.load();
    this.emit();
    return this.current;
  }

  async update(patch: Partial<Settings>): Promise<void> {
    this.current = parseSettings({ ...this.current, ...patch });
    this.emit();
    await this.repository.save(this.current);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    this.listeners.forEach((listener) => {
      listener(this.current);
    });
  }
}
