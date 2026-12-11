// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAppearance, resolveLocale } from '../../src/ui/appearance';
import { Router } from '../../src/ui/router';
import { BrowserSpeech, BrowserVibration } from '../../src/infrastructure/device-cues';
import { createTestContext } from '../helpers/context';

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 10));

describe('appearance', () => {
  it('resuelve el idioma: preferencia explícita o el del navegador', () => {
    expect(resolveLocale('en', ['es'])).toBe('en');
    expect(resolveLocale('auto', ['en-GB'])).toBe('en');
    expect(resolveLocale('auto', ['fr'])).toBe('es');
  });

  it('aplica tema e idioma al documento', () => {
    const root = document.documentElement;
    applyAppearance(root, 'dark', 'en');
    expect(root.dataset['theme']).toBe('dark');
    expect(root.lang).toBe('en');
    applyAppearance(root, 'auto', 'es');
    expect(root.dataset['theme']).toBeUndefined();
    expect(root.lang).toBe('es');
  });
});

describe('Router', () => {
  beforeEach(() => {
    window.location.hash = '';
    document.body.replaceChildren();
  });

  function setup(): { outlet: HTMLElement; router: Router; navigations: string[] } {
    const { ctx, navigations } = createTestContext();
    const outlet = document.createElement('main');
    document.body.append(outlet);
    const navigating = {
      ...ctx,
      navigate: (hash: string) => {
        navigations.push(hash);
        window.location.hash = hash;
      },
    };
    return { outlet, router: new Router(navigating, outlet), navigations };
  }

  it('dibuja la vista de inicio y cambia de vista con el hash', async () => {
    const { outlet, router } = setup();
    router.start();
    await tick();
    expect(outlet.querySelector('h1')?.textContent).toBe('BoxTimer');
    window.location.hash = '#/ajustes';
    await tick();
    expect(outlet.querySelector('h1')?.textContent).toBe('Ajustes');
  });

  it('una ruta desconocida o sin datos redirige al inicio', async () => {
    const { outlet, router, navigations } = setup();
    window.location.hash = '#/desconocida';
    router.start();
    await tick();
    expect(navigations).toContain('#/');
    await tick();
    expect(outlet.querySelector('h1')?.textContent).toBe('BoxTimer');
    window.location.hash = '#/ejecutar';
    await tick();
    expect(navigations.filter((hash) => hash === '#/').length).toBeGreaterThan(1);
  });

  it('refresh vuelve a dibujar la ruta actual', async () => {
    const { outlet, router } = setup();
    router.start();
    await tick();
    const before = outlet.firstElementChild;
    await router.refresh();
    expect(outlet.firstElementChild).not.toBe(before);
  });
});

describe('BrowserSpeech y BrowserVibration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('hablan con el idioma indicado y el calentamiento es silencioso', () => {
    const speak = vi.fn();
    const cancel = vi.fn();
    vi.stubGlobal('speechSynthesis', { speak, cancel });
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        lang = '';
        volume = 1;
        constructor(public text: string) {}
      },
    );
    const speech = new BrowserSpeech();
    speech.speak('Ya', 'en');
    speech.prime();
    const [spoken, primed] = speak.mock.calls.map(
      (call) => call[0] as { text: string; lang: string; volume: number },
    );
    expect(spoken).toMatchObject({ text: 'Ya', lang: 'en', volume: 1 });
    expect(primed).toMatchObject({ text: '', volume: 0 });
    expect(cancel).toHaveBeenCalledTimes(2);
  });

  it('sin SpeechSynthesis no fallan', () => {
    vi.stubGlobal('speechSynthesis', undefined);
    expect(() => {
      new BrowserSpeech().speak('x', 'es');
    }).not.toThrow();
  });

  it('vibran si hay API y la ignoran si no (iOS)', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    new BrowserVibration().vibrate([10, 20]);
    expect(vibrate).toHaveBeenCalledWith([10, 20]);
    Reflect.deleteProperty(navigator, 'vibrate');
    expect(() => {
      new BrowserVibration().vibrate([10]);
    }).not.toThrow();
  });
});
