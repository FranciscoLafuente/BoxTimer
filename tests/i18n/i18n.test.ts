import { describe, expect, it } from 'vitest';
import { PRESETS } from '../../src/domain/presets';
import { I18n, catalogKeys, detectLocale, interpolate } from '../../src/i18n';
import type { MessageKey } from '../../src/i18n';

describe('i18n', () => {
  it('todos los idiomas tienen exactamente las mismas claves', () => {
    expect([...catalogKeys('en')].sort()).toEqual([...catalogKeys('es')].sort());
  });

  it('ningún texto está vacío', () => {
    const i18n = new I18n('es');
    catalogKeys('es').forEach((key) => {
      expect(i18n.t(key as MessageKey).trim()).not.toBe('');
    });
  });

  it('cada plantilla tiene nombre en todos los idiomas', () => {
    (['es', 'en'] as const).forEach((locale) => {
      const i18n = new I18n(locale);
      PRESETS.forEach((preset) => {
        const text = i18n.t(`preset.${preset.id}` as MessageKey);
        expect(text).not.toBe('');
      });
    });
  });

  it('los marcadores {x} de cada texto coinciden entre idiomas', () => {
    const placeholders = (text: string): string[] =>
      [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
    const es = new I18n('es');
    const en = new I18n('en');
    catalogKeys('es').forEach((key) => {
      expect(placeholders(en.t(key as MessageKey))).toEqual(placeholders(es.t(key as MessageKey)));
    });
  });

  it('interpola parámetros y deja intactos los desconocidos', () => {
    expect(interpolate('Ronda {a} de {b}', { a: 1, b: 8 })).toBe('Ronda 1 de 8');
    expect(interpolate('Hola {x}', {})).toBe('Hola {x}');
    expect(interpolate('Hola {x}')).toBe('Hola {x}');
  });

  it('no interpreta propiedades heredadas como parámetros', () => {
    expect(interpolate('{constructor}', {})).toBe('{constructor}');
  });

  it('cambia de idioma', () => {
    const i18n = new I18n('es');
    expect(i18n.t('run.pause')).toBe('Pausa');
    i18n.setLocale('en');
    expect(i18n.t('run.pause')).toBe('Pause');
  });

  it('detecta el idioma del navegador con respaldo en español', () => {
    expect(detectLocale(['en-US', 'es'])).toBe('en');
    expect(detectLocale(['fr-FR', 'es-ES'])).toBe('es');
    expect(detectLocale(['fr', 'de'])).toBe('es');
    expect(detectLocale([])).toBe('es');
  });
});
