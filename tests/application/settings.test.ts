import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, SettingsStore, parseSettings } from '../../src/application/settings';
import type { Settings } from '../../src/application/settings';

describe('parseSettings', () => {
  it('acepta solo estilos de sonido conocidos', () => {
    expect(parseSettings({ soundStyle: 'boar' }).soundStyle).toBe('boar');
    expect(parseSettings({ soundStyle: 'trumpet' }).soundStyle).toBe('beep');
  });

  it('devuelve los valores por defecto ante entrada inválida', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('x')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({})).toEqual(DEFAULT_SETTINGS);
  });

  it('conserva los campos válidos y repara solo los inválidos', () => {
    const result = parseSettings({
      sound: false,
      volume: 500,
      theme: 'neon',
      language: 'en',
      countdownSeconds: 5,
      extra: 'x',
    });
    expect(result).toEqual({
      ...DEFAULT_SETTINGS,
      sound: false,
      language: 'en',
      countdownSeconds: 5,
    });
  });
});

describe('SettingsStore', () => {
  it('carga, actualiza, persiste y notifica', async () => {
    const stored: Settings[] = [];
    const repository = {
      load: () => Promise.resolve({ ...DEFAULT_SETTINGS, voice: true }),
      save: (settings: Settings) => {
        stored.push(settings);
        return Promise.resolve();
      },
    };
    const store = new SettingsStore(repository);
    const listener = vi.fn();
    store.subscribe(listener);
    await store.load();
    expect(store.value.voice).toBe(true);
    await store.update({ volume: 30 });
    expect(store.value.volume).toBe(30);
    expect(stored.at(-1)?.volume).toBe(30);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('un parche inválido no corrompe el estado', async () => {
    const store = new SettingsStore({
      load: () => Promise.resolve(DEFAULT_SETTINGS),
      save: () => Promise.resolve(),
    });
    await store.update({ volume: -5 });
    expect(store.value.volume).toBe(DEFAULT_SETTINGS.volume);
  });

  it('permite darse de baja', async () => {
    const store = new SettingsStore({
      load: () => Promise.resolve(DEFAULT_SETTINGS),
      save: () => Promise.resolve(),
    });
    const listener = vi.fn();
    store.subscribe(listener)();
    await store.update({ sound: false });
    expect(listener).not.toHaveBeenCalled();
  });
});
