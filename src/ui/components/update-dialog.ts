import type { Translate } from '../../i18n';
import type { UpdateChannel } from '../context';
import { h } from '../dom';

export interface UpdatePromptDeps {
  readonly updates: UpdateChannel;
  readonly translate: () => Translate;
  /** Falso mientras haya un entrenamiento en marcha: nunca se interrumpe con un diálogo. */
  readonly canInterrupt: () => boolean;
  readonly host: HTMLElement;
}

/**
 * Pregunta si instalar la nueva versión en cuanto el service worker avisa de que la hay.
 * «Cancelar» la descarta hasta el próximo inicio (la pantalla de inicio sigue ofreciendo
 * «Actualizar»). Devuelve la función que desmonta el aviso.
 */
export function mountUpdatePrompt(deps: UpdatePromptDeps): () => void {
  let dialog: HTMLElement | null = null;
  let dismissed = false;

  const close = (): void => {
    dialog?.remove();
    dialog = null;
  };

  const open = (): void => {
    const t = deps.translate();
    const cancel = h(
      'button',
      {
        class: 'button',
        attrs: { type: 'button' },
        on: {
          click: () => {
            dismissed = true;
            close();
          },
        },
      },
      t('dialog.cancel'),
    );
    const install = h(
      'button',
      {
        class: 'button button--primary',
        attrs: { type: 'button' },
        on: {
          click: () => {
            deps.updates.apply();
          },
        },
      },
      t('update.install'),
    );
    dialog = buildDialog(t('update.title'), cancel, install);
    deps.host.appendChild(dialog);
    install.focus();
  };

  const refresh = (): void => {
    const show = deps.updates.available() && !dismissed && deps.canInterrupt();
    if (show && dialog === null) {
      open();
    } else if (!show && dialog !== null && !deps.updates.available()) {
      close();
    }
  };

  const unsubscribe = deps.updates.onChange(refresh);
  // Si estaba entrenando cuando llegó el aviso, se muestra al salir del entrenamiento.
  window.addEventListener('hashchange', refresh);
  refresh();
  return () => {
    unsubscribe();
    window.removeEventListener('hashchange', refresh);
    close();
  };
}

function buildDialog(
  title: string,
  cancel: HTMLButtonElement,
  install: HTMLButtonElement,
): HTMLElement {
  return h(
    'div',
    {
      class: 'dialog-backdrop',
      on: {
        keydown: (event) => {
          if (event.key === 'Escape') {
            cancel.click();
          }
        },
      },
    },
    h(
      'div',
      {
        class: 'dialog',
        attrs: { role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'update-title' },
      },
      h('h2', { class: 'dialog__title', attrs: { id: 'update-title' } }, title),
      h('div', { class: 'dialog__actions' }, cancel, install),
    ),
  );
}
