import { h } from '../dom';
import { icon } from '../icons';
import type { IconName } from '../icons';

/**
 * Botón redondo con icono; el texto queda como nombre accesible (aria-label y title).
 * Es el mismo en toda la app: cada pantalla solo ajusta su tamaño por CSS.
 */
export function iconButton(
  name: IconName,
  label: string,
  className: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = h('button', {
    class: `button button--control ${className}`.trim(),
    attrs: { type: 'button', 'aria-label': label, title: label },
    on: { click: onClick },
  });
  button.appendChild(icon(name));
  return button;
}

/** Botón de volver/salir común a editor, ajustes y pantalla de ejecución. */
export function backButton(label: string, onClick: () => void, className = ''): HTMLButtonElement {
  return iconButton('back', label, `button--back ${className}`, onClick);
}
