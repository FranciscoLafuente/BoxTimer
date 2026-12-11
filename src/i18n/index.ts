import { en } from './en';
import { es } from './es';
import type { MessageKey, Messages } from './es';
import { DEFAULT_LOCALE } from './locales';
import type { Locale } from './locales';

export type { Locale } from './locales';
export { DEFAULT_LOCALE, LOCALES, detectLocale, isLocale } from './locales';
export type { MessageKey } from './es';

export type TranslationParams = Readonly<Record<string, string | number>>;

/** Catálogo de idiomas. Para añadir uno: crear su archivo y registrarlo aquí (y en `locales.ts`). */
const CATALOGS: Record<Locale, Messages> = { es, en };

const PLACEHOLDER = /\{(\w+)\}/g;

export function interpolate(template: string, params?: TranslationParams): string {
  if (params === undefined) {
    return template;
  }
  return template.replace(PLACEHOLDER, (match, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}

export class I18n {
  private current: Locale;

  constructor(locale: Locale = DEFAULT_LOCALE) {
    this.current = locale;
  }

  get locale(): Locale {
    return this.current;
  }

  setLocale(locale: Locale): void {
    this.current = locale;
  }

  /** Se declara como propiedad flecha para poder pasarla como callback sin perder `this`. */
  readonly t = (key: MessageKey, params?: TranslationParams): string =>
    interpolate(CATALOGS[this.current][key], params);
}

export type Translate = I18n['t'];

export function catalogKeys(locale: Locale): readonly string[] {
  return Object.keys(CATALOGS[locale]);
}
