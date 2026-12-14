import { defaultConfig } from '../../domain/presets';
import type { SavedTimer, TimerKind } from '../../domain/types';
import { TIMER_KINDS } from '../../domain/types';
import type { MessageKey, Translate } from '../../i18n';
import type { AppContext, View } from '../context';
import { iconButton } from '../components/icon-button';
import { h, replaceChildren, setText } from '../dom';
import { icon } from '../icons';
import { describeConfig, totalDuration } from '../format';
import { routeHash } from '../routes';
import { EDITOR_FIELDS } from './editor-fields';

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

  /** `moved`: temporizador que acaba de cambiar de sitio; conserva el foco para seguir moviéndolo. */
  async load(movedId?: string, direction?: 'up' | 'down'): Promise<void> {
    const timers = await this.ctx.library.list();
    const items =
      timers.length === 0
        ? [h('li', { class: 'muted' }, this.t('home.empty'))]
        : timers.map((timer, index) =>
            this.timerCard(timer, { first: index === 0, last: index === timers.length - 1 }),
          );
    replaceChildren(this.savedList, ...items);
    if (movedId !== undefined && direction !== undefined) {
      this.focusMove(movedId, direction);
    }
  }

  private focusMove(id: string, direction: 'up' | 'down'): void {
    const card = [...this.savedList.children].find((item) => item.getAttribute('data-id') === id);
    const other = direction === 'up' ? 'down' : 'up';
    (
      card?.querySelector<HTMLElement>(`[data-move="${direction}"]`) ??
      card?.querySelector<HTMLElement>(`[data-move="${other}"]`)
    )?.focus();
  }

  private buildLayout(): HTMLElement {
    const settings = h(
      'button',
      {
        class: 'button button--ghost button--icon',
        attrs: {
          type: 'button',
          'aria-label': this.t('home.settings'),
          title: this.t('home.settings'),
        },
        on: {
          click: () => {
            this.ctx.navigate(routeHash.settings);
          },
        },
      },
      h('span', { attrs: { 'aria-hidden': true } }, '⚙'),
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
      this.kindButtons(),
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
    // Los intervalos personalizados se abren desde el editor de Intervalos.
    const buttons = TIMER_KINDS.filter((kind) => kind !== 'custom').map((kind) =>
      h(
        'button',
        {
          class: `pill pill--${kind}`,
          attrs: { type: 'button' },
          on: {
            click: () => {
              this.openKind(kind);
            },
          },
        },
        this.t(`kind.${kind}`),
      ),
    );
    return h('div', { class: 'pill-list' }, ...buttons);
  }

  /** Los tipos sin parámetros (cronómetro) arrancan directamente; el resto abre su editor. */
  private openKind(kind: TimerKind): void {
    if (EDITOR_FIELDS[kind].length === 0) {
      this.ctx.pendingRun = { name: this.t(`kind.${kind}`), config: defaultConfig(kind) };
      this.ctx.navigate(routeHash.run);
      return;
    }
    this.ctx.navigate(routeHash.newTimer(kind));
  }

  private timerCard(timer: SavedTimer, position: { first: boolean; last: boolean }): HTMLElement {
    const total = totalDuration(timer.config);
    const summary = [
      describeConfig(timer.config, this.t),
      total === null ? null : this.t('summary.total', { time: total }),
    ];
    const name = timer.name;
    const act = (key: MessageKey): string => `${this.t(key)}: ${name}`;
    return h(
      'li',
      { class: 'card', attrs: { 'data-id': timer.id } },
      h('h3', { class: 'card__title' }, name),
      h('p', { class: 'card__summary' }, summary.filter((part) => part !== null).join(' · ')),
      h(
        'div',
        { class: 'card__actions' },
        h(
          'div',
          { class: 'card__group' },
          iconButton('play', act('action.start'), 'button--primary', () => {
            this.run(timer);
          }),
          iconButton('edit', act('action.edit'), '', () => {
            this.ctx.navigate(routeHash.edit(timer.id));
          }),
          iconButton('share', act('action.share'), '', () => {
            void this.share(timer);
          }),
          this.deleteButton(timer),
        ),
        h(
          'div',
          { class: 'card__group' },
          // El primero no puede subir y el último no puede bajar; con uno solo no hay flechas.
          position.first ? null : this.moveButton(timer, 'up'),
          position.last ? null : this.moveButton(timer, 'down'),
        ),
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

  private moveButton(timer: SavedTimer, direction: 'up' | 'down'): HTMLButtonElement {
    const key = direction === 'up' ? 'action.moveUp' : 'action.moveDown';
    const button = iconButton(direction, `${this.t(key)}: ${timer.name}`, 'card__move', () => {
      void this.ctx.library.move(timer.id, direction).then(() => this.load(timer.id, direction));
    });
    button.dataset['move'] = direction;
    return button;
  }

  /** Borrado en dos pasos (sin diálogos modales): el primer toque pide confirmación. */
  private deleteButton(timer: SavedTimer): HTMLButtonElement {
    let armed: ReturnType<typeof setTimeout> | undefined;
    const label = `${this.t('action.delete')}: ${timer.name}`;
    const button = iconButton('trash', label, 'button--danger-outline', () => {
      if (armed === undefined) {
        this.setDeleteArmed(button, true, `${this.t('action.confirmDelete')}: ${timer.name}`);
        armed = setTimeout(() => {
          armed = undefined;
          this.setDeleteArmed(button, false, label);
        }, DELETE_CONFIRM_MS);
        return;
      }
      clearTimeout(armed);
      void this.ctx.library.remove(timer.id).then(() => this.load());
    });
    return button;
  }

  private setDeleteArmed(button: HTMLButtonElement, armed: boolean, label: string): void {
    button.classList.toggle('button--danger', armed);
    button.setAttribute('aria-label', label);
    button.title = label;
    button.replaceChildren(icon(armed ? 'check' : 'trash'));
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
