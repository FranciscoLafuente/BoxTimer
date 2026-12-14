import { SECONDS_PER_MINUTE } from '../../domain/time';
import type { Translate } from '../../i18n';
import { h } from '../dom';

export interface TimePickerOptions {
  readonly title: string;
  readonly seconds: number;
  readonly minSeconds: number;
  readonly maxSeconds: number;
  readonly translate: Translate;
  readonly host: HTMLElement;
  onSelect(seconds: number): void;
  /** Se llama al cerrar el selector, sea cual sea el motivo (para devolver el foco). */
  onClose(): void;
}

/** Alto de una fila si el navegador aún no la ha maquetado (pruebas en jsdom). */
const FALLBACK_ROW_PX = 44;

interface Wheel {
  readonly element: HTMLElement;
  readonly value: () => number;
  readonly select: (value: number) => void;
}

const two = (value: number): string => String(value).padStart(2, '0');

/**
 * Rueda vertical con ajuste a cada valor (scroll-snap): se desliza arriba o abajo y la fila
 * que queda en el centro es la elegida. También se maneja con las flechas del teclado.
 */
function wheel(label: string, unit: string, max: number, initial: number): Wheel {
  let current = initial;
  const rows = Array.from({ length: max + 1 }, (_, value) =>
    h('div', { class: 'wheel__row', attrs: { 'aria-hidden': 'true' } }, two(value)),
  );
  const rowHeight = (): number => {
    const measured = rows[0]?.getBoundingClientRect().height ?? 0;
    return measured > 0 ? measured : FALLBACK_ROW_PX;
  };
  const element = h(
    'div',
    {
      class: 'wheel',
      attrs: {
        role: 'spinbutton',
        tabindex: 0,
        'aria-label': label,
        'aria-valuemin': 0,
        'aria-valuemax': max,
        'aria-valuenow': initial,
        'aria-valuetext': `${String(initial)} ${unit}`,
      },
    },
    h('div', { class: 'wheel__pad' }),
    ...rows,
    h('div', { class: 'wheel__pad' }),
  );
  const highlight = (value: number): void => {
    current = value;
    rows.forEach((row, index) => {
      row.classList.toggle('wheel__row--selected', index === value);
    });
    element.setAttribute('aria-valuenow', String(value));
    element.setAttribute('aria-valuetext', `${String(value)} ${unit}`);
  };
  const select = (value: number): void => {
    const clamped = Math.min(max, Math.max(0, value));
    highlight(clamped);
    element.scrollTop = clamped * rowHeight();
  };
  element.addEventListener('scroll', () => {
    const index = Math.min(max, Math.max(0, Math.round(element.scrollTop / rowHeight())));
    if (index !== current) {
      highlight(index);
    }
  });
  element.addEventListener('keydown', (event) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[event.key as 'ArrowUp' | 'ArrowDown'] as
      number | undefined;
    if (step !== undefined) {
      event.preventDefault();
      select(current + step);
    }
  });
  rows.forEach((row, index) => {
    row.addEventListener('click', () => {
      select(index);
    });
  });
  return { element, value: () => current, select };
}

/** Ventana con dos ruedas (minutos y segundos) para elegir una duración. */
export function openTimePicker(options: TimePickerOptions): void {
  const { translate: t, minSeconds, maxSeconds } = options;
  const clamp = (seconds: number): number => Math.min(maxSeconds, Math.max(minSeconds, seconds));
  const initial = clamp(Number.isFinite(options.seconds) ? options.seconds : minSeconds);
  const maxMinutes = Math.floor(maxSeconds / SECONDS_PER_MINUTE);
  const minutes = wheel(t('editor.minutes'), t('editor.minutes'), maxMinutes, 0);
  const seconds = wheel(t('editor.seconds'), t('editor.seconds'), SECONDS_PER_MINUTE - 1, 0);

  let backdrop: HTMLElement | null = null;
  const close = (): void => {
    backdrop?.remove();
    backdrop = null;
    options.onClose();
  };
  const accept = h(
    'button',
    {
      class: 'button button--primary',
      attrs: { type: 'button' },
      on: {
        click: () => {
          const total = minutes.value() * SECONDS_PER_MINUTE + seconds.value();
          options.onSelect(clamp(total));
          close();
        },
      },
    },
    t('dialog.accept'),
  );
  const cancel = h(
    'button',
    { class: 'button', attrs: { type: 'button' }, on: { click: close } },
    t('dialog.cancel'),
  );
  backdrop = h(
    'div',
    {
      class: 'dialog-backdrop',
      on: {
        keydown: (event) => {
          if (event.key === 'Escape') {
            close();
          }
        },
      },
    },
    h(
      'div',
      {
        class: 'dialog dialog--picker',
        attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': options.title },
      },
      h('h2', { class: 'dialog__title' }, options.title),
      h(
        'div',
        { class: 'picker' },
        h('div', { class: 'picker__band', attrs: { 'aria-hidden': 'true' } }),
        minutes.element,
        h('span', { class: 'picker__unit' }, t('editor.minutes')),
        seconds.element,
        h('span', { class: 'picker__unit' }, t('editor.seconds')),
      ),
      h('div', { class: 'dialog__actions' }, cancel, accept),
    ),
  );
  options.host.appendChild(backdrop);
  // Las posiciones solo se pueden fijar con las ruedas ya maquetadas.
  minutes.select(Math.floor(initial / SECONDS_PER_MINUTE));
  seconds.select(initial % SECONDS_PER_MINUTE);
  minutes.element.focus();
}
