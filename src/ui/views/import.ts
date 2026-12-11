import { decodeShare } from '../../application/share';
import type { TimerDraft } from '../../domain/types';
import type { AppContext, View } from '../context';
import { h, setText } from '../dom';
import { describeConfig, totalDuration } from '../format';
import { routeHash } from '../routes';

function preview(ctx: AppContext, draft: TimerDraft): HTMLElement {
  const { t } = ctx.i18n;
  const total = totalDuration(draft.config);
  return h(
    'div',
    { class: 'card' },
    // Nombre y resumen proceden de un enlace no confiable: solo se insertan como texto.
    h('h2', { class: 'card__title' }, draft.name),
    h('p', { class: 'card__summary' }, t(`kind.${draft.config.kind}`)),
    h('p', { class: 'card__summary' }, describeConfig(draft.config, t)),
    total === null ? null : h('p', { class: 'card__summary' }, t('summary.total', { time: total })),
  );
}

/** Pantalla de confirmación para un temporizador recibido por enlace. Nunca se guarda sin confirmar. */
export function createImportView(ctx: AppContext, payload: string): View {
  const { t } = ctx.i18n;
  const result = decodeShare(payload);
  const goHome = (): void => {
    ctx.navigate(routeHash.home);
  };
  const discard = h(
    'button',
    { class: 'button', attrs: { type: 'button' }, on: { click: goHome } },
    t('import.discard'),
  );
  const heading = h('h1', { class: 'view__title', attrs: { tabindex: -1 } }, t('import.title'));
  if (!result.ok) {
    return {
      element: h(
        'section',
        { class: 'view' },
        h('header', { class: 'view__header' }, heading),
        h('p', { class: 'field__error', attrs: { role: 'alert' } }, t('import.invalid')),
        h('div', { class: 'actions' }, discard),
      ),
    };
  }
  const status = h('p', { class: 'editor__status', attrs: { role: 'status' } });
  const save = h(
    'button',
    {
      class: 'button button--primary',
      attrs: { type: 'button' },
      on: {
        click: () => {
          ctx.library.save(result.value).then(goHome, () => {
            setText(status, t('error.storage'));
          });
        },
      },
    },
    t('import.save'),
  );
  return {
    element: h(
      'section',
      { class: 'view' },
      h('header', { class: 'view__header' }, heading),
      h('p', { class: 'muted' }, t('import.warning')),
      preview(ctx, result.value),
      h('div', { class: 'actions' }, save, discard),
      status,
    ),
  };
}
