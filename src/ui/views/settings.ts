import { SOUND_STYLES } from '../../application/settings';
import type {
  LanguagePreference,
  Settings,
  SoundStyle,
  ThemePreference,
} from '../../application/settings';
import type { MessageKey, Translate } from '../../i18n';
import type { AppContext, View } from '../context';
import { h } from '../dom';
import { routeHash } from '../routes';

type Option<T extends string> = readonly [T, MessageKey];

const THEME_OPTIONS: readonly Option<ThemePreference>[] = [
  ['auto', 'theme.auto'],
  ['dark', 'theme.dark'],
  ['light', 'theme.light'],
];
const LANGUAGE_OPTIONS: readonly Option<LanguagePreference>[] = [
  ['auto', 'language.auto'],
  ['es', 'language.es'],
  ['en', 'language.en'],
];
const SOUND_OPTIONS: readonly Option<SoundStyle>[] = SOUND_STYLES.map(
  (style) => [style, `sound.${style}` satisfies MessageKey] as const,
);
const COUNTDOWN_SECONDS = [0, 3, 5, 10] as const;

class SettingsView {
  readonly element: HTMLElement;
  private readonly t: Translate;

  constructor(private readonly ctx: AppContext) {
    this.t = ctx.i18n.t;
    this.element = this.buildLayout();
  }

  private patch(change: Partial<Settings>): void {
    void this.ctx.settings.update(change);
  }

  private buildLayout(): HTMLElement {
    const s = this.ctx.settings.value;
    const back = h(
      'button',
      {
        class: 'button button--ghost',
        attrs: { type: 'button' },
        on: {
          click: () => {
            this.ctx.navigate(routeHash.home);
          },
        },
      },
      `← ${this.t('editor.back')}`,
    );
    const test = h(
      'button',
      {
        class: 'button',
        attrs: { type: 'button' },
        on: {
          click: () => {
            this.ctx.previewSound();
          },
        },
      },
      this.t('settings.test'),
    );
    return h(
      'section',
      { class: 'view settings' },
      h(
        'header',
        { class: 'view__header' },
        back,
        h('h1', { class: 'view__title', attrs: { tabindex: -1 } }, this.t('settings.title')),
      ),
      this.toggle('settings.sound', s.sound, (sound) => {
        this.patch({ sound });
      }),
      this.select('settings.soundStyle', SOUND_OPTIONS, s.soundStyle, (soundStyle) => {
        this.patch({ soundStyle });
        // Al elegir un sonido se oye al momento, para comparar sin buscar el botón de prueba.
        this.ctx.previewSound();
      }),
      this.volume(s.volume),
      this.toggle('settings.voice', s.voice, (voice) => {
        this.patch({ voice });
      }),
      this.toggle('settings.vibration', s.vibration, (vibration) => {
        this.patch({ vibration });
      }),
      this.countdown(s.countdownSeconds),
      test,
      this.select('settings.theme', THEME_OPTIONS, s.theme, (theme) => {
        this.patch({ theme });
      }),
      this.select('settings.language', LANGUAGE_OPTIONS, s.language, (language) => {
        this.patch({ language });
      }),
      h('p', { class: 'muted' }, this.t('settings.privacy')),
      h('p', { class: 'muted' }, this.t('settings.version', { version: this.ctx.version })),
    );
  }

  private toggle(
    key: MessageKey,
    checked: boolean,
    onChange: (value: boolean) => void,
  ): HTMLElement {
    const input = h('input', {
      class: 'switch',
      attrs: { type: 'checkbox', role: 'switch', checked },
      on: {
        change: () => {
          onChange(input.checked);
        },
      },
    });
    return h('label', { class: 'row' }, h('span', {}, this.t(key)), input);
  }

  private volume(value: number): HTMLElement {
    const input = h('input', {
      class: 'range',
      attrs: { type: 'range', min: 0, max: 100, step: 5, value },
      on: {
        change: () => {
          this.patch({ volume: Number(input.value) });
        },
      },
    });
    return h('label', { class: 'row' }, h('span', {}, this.t('settings.volume')), input);
  }

  private countdown(value: number): HTMLElement {
    const options = COUNTDOWN_SECONDS.map(
      (seconds) =>
        [
          String(seconds),
          seconds === 0
            ? this.t('settings.countdownOff')
            : this.t('settings.countdownSeconds', { n: seconds }),
        ] as const,
    );
    return this.rawSelect('settings.countdown', options, String(value), (selected) => {
      this.patch({ countdownSeconds: Number(selected) });
    });
  }

  private select<T extends string>(
    key: MessageKey,
    options: readonly Option<T>[],
    value: T,
    onChange: (value: T) => void,
  ): HTMLElement {
    const labelled = options.map(
      ([optionValue, labelKey]) => [optionValue, this.t(labelKey)] as const,
    );
    return this.rawSelect(key, labelled, value, (selected) => {
      const match = options.find(([candidate]) => candidate === selected);
      if (match !== undefined) {
        onChange(match[0]);
      }
    });
  }

  private rawSelect(
    key: MessageKey,
    options: readonly (readonly [string, string])[],
    value: string,
    onChange: (value: string) => void,
  ): HTMLElement {
    const select = h(
      'select',
      {
        class: 'input',
        on: {
          change: () => {
            onChange(select.value);
          },
        },
      },
      ...options.map(([optionValue, text]) =>
        h('option', { attrs: { value: optionValue, selected: optionValue === value } }, text),
      ),
    );
    return h('label', { class: 'row' }, h('span', {}, this.t(key)), select);
  }
}

export function createSettingsView(ctx: AppContext): View {
  return { element: new SettingsView(ctx).element };
}
