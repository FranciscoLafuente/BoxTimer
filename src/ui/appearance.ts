import type { LanguagePreference, ThemePreference } from '../application/settings';
import { detectLocale } from '../i18n';
import type { Locale } from '../i18n';

export function resolveLocale(
  preference: LanguagePreference,
  browserLanguages: readonly string[],
): Locale {
  return preference === 'auto' ? detectLocale(browserLanguages) : preference;
}

/** Aplica tema e idioma al documento sin estilos en línea (compatible con CSP). */
export function applyAppearance(root: HTMLElement, theme: ThemePreference, locale: Locale): void {
  if (theme === 'auto') {
    delete root.dataset['theme'];
  } else {
    root.dataset['theme'] = theme;
  }
  root.lang = locale;
}
