import './ui/styles.css';
import { registerSW } from 'virtual:pwa-register';
import { seedStarterTimers, TimerLibrary } from './application/library';
import type { ScreenAwake } from './application/ports';
import { TimerSession } from './application/session';
import { SettingsStore } from './application/settings';
import { buildShareUrl } from './application/share';
import { I18n } from './i18n';
import { WebAudioSounds } from './infrastructure/audio';
import { BrowserSpeech, BrowserVibration, DeviceCuePlayer } from './infrastructure/device-cues';
import { shareLink } from './infrastructure/share-link';
import {
  LocalStorageSettingsRepository,
  LocalStorageStarterFlag,
  LocalStorageTimerRepository,
  type KeyValueStore,
  getBrowserStorage,
} from './infrastructure/storage';
import { intervalScheduler, randomId, systemClock } from './infrastructure/system';
import { createBrowserWakeLock } from './infrastructure/wake-lock';
import { applyAppearance, resolveLocale } from './ui/appearance';
import type { AppContext, UpdateChannel } from './ui/context';
import { mountUpdatePrompt } from './ui/components/update-dialog';
import { parseRoute, routeHash } from './ui/routes';
import { Router } from './ui/router';

function createUpdateChannel(): UpdateChannel {
  let available = false;
  const listeners = new Set<() => void>();
  const apply = import.meta.env.PROD
    ? registerSW({
        onNeedRefresh() {
          available = true;
          listeners.forEach((listener) => {
            listener();
          });
        },
        onRegisterError(error: unknown) {
          console.error('No se pudo registrar el service worker', error);
        },
      })
    : () => Promise.resolve();
  return {
    available: () => available,
    apply: () => {
      void apply(true);
    },
    onChange: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Biblioteca de temporizadores, con los iniciales (Tabata) guardados la primera vez. */
async function createLibrary(storage: KeyValueStore): Promise<TimerLibrary> {
  const library = new TimerLibrary(new LocalStorageTimerRepository(storage), systemClock, randomId);
  await seedStarterTimers(library, new LocalStorageStarterFlag(storage));
  return library;
}

/** Raíz de composición: único lugar donde se instancian y conectan las implementaciones. */
async function bootstrap(outlet: HTMLElement): Promise<void> {
  const storage = getBrowserStorage();
  const settings = new SettingsStore(new LocalStorageSettingsRepository(storage));
  await settings.load();
  const library = await createLibrary(storage);

  const i18n = new I18n(resolveLocale(settings.value.language, navigator.languages));
  const cuePlayer = new DeviceCuePlayer({
    sounds: new WebAudioSounds({ baseUrl: import.meta.env.BASE_URL }),
    speech: new BrowserSpeech(),
    vibration: new BrowserVibration(),
    settings: () => settings.value,
    translate: i18n.t,
    locale: () => i18n.locale,
  });

  const ctx: AppContext = {
    i18n,
    settings,
    library,
    screenAwake: createBrowserWakeLock(),
    updates: createUpdateChannel(),
    version: __APP_VERSION__,
    pendingRun: null,
    navigate: (hash) => {
      window.location.hash = hash;
    },
    createSession: (plan) =>
      new TimerSession(plan, {
        clock: systemClock,
        scheduler: intervalScheduler,
        cues: cuePlayer,
        countdownFrom: settings.value.countdownSeconds,
      }),
    unlockFeedback: () => {
      cuePlayer.unlock();
    },
    previewSound: () => {
      cuePlayer.unlock();
      cuePlayer.play({
        type: 'phaseStart',
        phase: {
          kind: 'work',
          durationMs: 1000,
          direction: 'down',
          round: 1,
          totalRounds: 1,
          set: 1,
          totalSets: 1,
        },
      });
    },
    share: (draft) => shareLink(buildShareUrl(window.location.href, draft), draft.name),
  };

  const router = new Router(ctx, outlet);
  const syncAppearance = (): void => {
    const locale = resolveLocale(settings.value.language, navigator.languages);
    const changed = locale !== i18n.locale;
    i18n.setLocale(locale);
    applyAppearance(document.documentElement, settings.value.theme, locale);
    if (changed) {
      void router.refresh();
    }
  };
  settings.subscribe(syncAppearance);
  applyAppearance(document.documentElement, settings.value.theme, i18n.locale);
  if (window.location.hash === '') {
    window.location.hash = routeHash.home;
  }
  router.start();
  startAppBehaviors(ctx);
}

/** Comportamientos de toda la app, al margen de la pantalla actual. */
function startAppBehaviors(ctx: AppContext): void {
  keepScreenAwake(ctx.screenAwake);
  mountUpdatePrompt({
    updates: ctx.updates,
    translate: () => ctx.i18n.t,
    canInterrupt: () => parseRoute(window.location.hash).name !== 'run',
    host: document.body,
  });
}

/**
 * La pantalla no se bloquea mientras la app esté en primer plano. Algunos navegadores (iOS)
 * solo conceden el bloqueo tras un gesto del usuario: si falla al abrir, se reintenta al primer toque.
 */
function keepScreenAwake(screenAwake: ScreenAwake): void {
  void screenAwake.start();
  document.addEventListener(
    'pointerdown',
    () => {
      if (screenAwake.status !== 'active') {
        void screenAwake.start();
      }
    },
    { once: true },
  );
}

const outlet = document.getElementById('app');
if (outlet === null) {
  throw new Error('No se encontró el contenedor #app.');
}
bootstrap(outlet).catch((error: unknown) => {
  console.error('Error al iniciar la aplicación', error);
  outlet.textContent = 'No se pudo iniciar la aplicación. Recarga la página.';
});
