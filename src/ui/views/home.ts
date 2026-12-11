import { PRESETS } from '../../domain/presets';
import type { SavedTimer } from '../../domain/types';
import { TIMER_KINDS } from '../../domain/types';
import type { MessageKey, Translate } from '../../i18n';
import type { AppContext, View } from '../context';
import { h, replaceChildren, setText } from '../dom';
import { describeConfig, totalDuration } from '../format';
import { routeHash } from '../routes';

const DELETE_CONFIRM_MS = 3000;

class HomeView {
  readonly element: HTMLElement;
  private readonly t: Translate;
  private readonly savedList = h('ul', { class: 'card-list' });
  private readonly banner = h('div', { class: 'banner', attrs: { role: 'status', hidden: true } });
  private readonly status = h('p', { class: 'editor__status', attrs: { role: 'status' } });
  private readonly unsubscribe: () => void;

  constructor(private readonly ctx: AppContext) {
    this.t = ctx.i18n.t;
    this.element = this.buildLayout();
    this.renderBanner();
    this.unsubscribe = ctx.updates.onChange(() => {
      this.renderBanner();
    });
  }

  dispose(): void {
    this.unsubscribe();
  }

  async load(): Promise<void> {
    const timers = await this.ctx.library.list();
    const items =
      timers.length === 0
        ? [h('li', { class: 'muted' }, this.t('home.empty'))]
        : timers.map((timer) => this.timerCard(timer));
    replaceChildren(this.savedList, ...items);
  }

  private buildLayout(): HTMLElement {
    const settings = h(
      'button',
      {
        class: 'button button--ghost',
        attrs: { type: 'button', 'aria-label': this.t('home.settings') },
        on: {
          click: () => {
            this.ctx.navigate(routeHash.settings);
          },
        },
      },
      `⚙ ${this.t('home.settings')}`,
    );
    return h(
      'section',
      { class: 'view home' },
      h(
        'header',
        { class: 'view__header' },
        h('h1', { class: 'view__title', attrs: { tabindex: -1 } }, this.t('home.title')),
        settings,
      ),
      this.banner,
      this.section('home.new', this.kindButtons()),
      this.section('home.presets', this.presetButtons()),
      this.section('home.saved', this.savedList),
      this.status,
    );
  }

  private section(titleKey: MessageKey, content: HTMLElement): HTMLElement {
    return h(
      'section',
      { class: 'section' },
      h('h2', { class: 'section__title' }, this.t(titleKey)),
      content,
    );
  }

  private kindButtons(): HTMLElement {
    const buttons = TIMER_KINDS.map((kind) =>
      h(
        'button',
        {
          class: 'tile',
          attrs: { type: 'button' },
          on: {
            click: () => {
              this.ctx.navigate(routeHash.newTimer(kind));
            },
          },
        },
        h('span', { class: 'tile__title' }, this.t(`kind.${kind}`)),
        h('span', { class: 'tile__desc' }, this.t(`kind.${kind}.desc`)),
      ),
    );
    return h('div', { class: 'tile-grid' }, ...buttons);
  }

  private presetButtons(): HTMLElement {
    const buttons = PRESETS.map((preset) =>
      h(
        'button',
        {
          class: 'chip',
          attrs: { type: 'button' },
          on: {
            click: () => {
              this.ctx.navigate(routeHash.preset(preset.id));
            },
          },
        },
        this.t(`preset.${preset.id}` as MessageKey),
      ),
    );
    return h('div', { class: 'chip-row' }, ...buttons);
  }

  private timerCard(timer: SavedTimer): HTMLElement {
    const total = totalDuration(timer.config);
    const summary = [
      describeConfig(timer.config, this.t),
      total === null ? null : this.t('summary.total', { time: total }),
    ];
    return h(
      'li',
      { class: 'card' },
      h('h3', { class: 'card__title' }, timer.name),
      h('p', { class: 'card__summary' }, summary.filter((part) => part !== null).join(' · ')),
      h(
        'div',
        { class: 'card__actions' },
        this.actionButton('action.start', 'button button--primary', () => {
          this.run(timer);
        }),
        this.actionButton('action.edit', 'button', () => {
          this.ctx.navigate(routeHash.edit(timer.id));
        }),
        this.actionButton('action.share', 'button', () => {
          void this.share(timer);
        }),
        this.deleteButton(timer),
      ),
    );
  }

  private actionButton(key: MessageKey, className: string, onClick: () => void): HTMLButtonElement {
    return h(
      'button',
      { class: className, attrs: { type: 'button' }, on: { click: onClick } },
      this.t(key),
    );
  }

  /** Borrado en dos pasos (sin diálogos modales): el primer toque pide confirmación. */
  private deleteButton(timer: SavedTimer): HTMLButtonElement {
    let armed: ReturnType<typeof setTimeout> | undefined;
    const button = this.actionButton('action.delete', 'button button--danger', () => {
      if (armed === undefined) {
        setText(button, this.t('action.confirmDelete'));
        armed = setTimeout(() => {
          armed = undefined;
          setText(button, this.t('action.delete'));
        }, DELETE_CONFIRM_MS);
        return;
      }
      clearTimeout(armed);
      void this.ctx.library.remove(timer.id).then(() => this.load());
    });
    return button;
  }

  private run(timer: SavedTimer): void {
    this.ctx.pendingRun = { name: timer.name, config: timer.config };
    this.ctx.navigate(routeHash.run);
  }

  private async share(timer: SavedTimer): Promise<void> {
    const outcome = await this.ctx.share({ name: timer.name, config: timer.config });
    const messages = { copied: 'action.copied', failed: 'action.shareFailed' } as const;
    setText(
      this.status,
      outcome === 'copied' || outcome === 'failed' ? this.t(messages[outcome]) : '',
    );
  }

  private renderBanner(): void {
    const available = this.ctx.updates.available();
    this.banner.hidden = !available;
    if (!available) {
      replaceChildren(this.banner);
      return;
    }
    replaceChildren(
      this.banner,
      h('span', {}, this.t('home.updateAvailable')),
      this.actionButton('home.update', 'button button--primary', () => {
        this.ctx.updates.apply();
      }),
    );
  }
}

export async function createHomeView(ctx: AppContext): Promise<View> {
  const view = new HomeView(ctx);
  await view.load();
  return {
    element: view.element,
    dispose: () => {
      view.dispose();
    },
  };
}
