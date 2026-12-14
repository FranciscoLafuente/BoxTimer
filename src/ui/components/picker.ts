import { SECONDS_PER_MINUTE } from '../../domain/time';
import type { Translate } from '../../i18n';
import { h } from '../dom';

/** Alto de una fila si el navegador aún no la ha maquetado (pruebas en jsdom). */
const FALLBACK_ROW_PX = 44;

interface WheelSpec {
  /** Nombre accesible de la rueda. */
  readonly label: string;
  /** Unidad que se muestra a su derecha (vacía si no hay). */
  readonly unit: string;
  readonly min: number;
  readonly max: number;
  readonly initial: number;
  /** Rellena con ceros a dos cifras (tiempos). */
  readonly pad: boolean;
}

interface Wheel {
  readonly element: HTMLElement;
  readonly value: () => number;
  readonly select: (value: number) => void;
}

/**
 * Rueda vertical con ajuste a cada valor (scroll-snap): se desliza arriba o abajo y la fila
 * que queda en el centro es la elegida. También se maneja con las flechas del teclado.
 */
function wheel(spec: WheelSpec): Wheel {
  const { min, max, unit } = spec;
  let current = spec.initial;
  const format = (value: number): string =>
    spec.pad ? String(value).padStart(2, '0') : String(value);
  const rows = Array.from({ length: max - min + 1 }, (_, index) =>
    h('div', { class: 'wheel__row', attrs: { 'aria-hidden': 'true' } }, format(min + index)),
  );
  const rowHeight = (): number => {
    const measured = rows[0]?.getBoundingClientRect().height ?? 0;
    return measured > 0 ? measured : FALLBACK_ROW_PX;
  };
  const describe = (value: number): string => `${String(value)} ${unit}`.trim();
  const element = h(
    'div',
    {
      class: 'wheel',
      attrs: {
        role: 'spinbutton',
        tabindex: 0,
        'aria-label': spec.label,
        'aria-valuemin': min,
        'aria-valuemax': max,
        'aria-valuenow': spec.initial,
        'aria-valuetext': describe(spec.initial),
      },
    },
    h('div', { class: 'wheel__pad' }),
    ...rows,
    h('div', { class: 'wheel__pad' }),
  );
  const highlight = (value: number): void => {
    current = value;
    rows.forEach((row, index) => {
      row.classList.toggle('wheel__row--selected', min + index === value);
    });
    element.setAttribute('aria-valuenow', String(value));
    element.setAttribute('aria-valuetext', describe(value));
  };
  const select = (value: number): void => {
    const clamped = Math.min(max, Math.max(min, value));
    highlight(clamped);
    element.scrollTop = (clamped - min) * rowHeight();
  };
  element.addEventListener('scroll', () => {
    const index = Math.min(max - min, Math.max(0, Math.round(element.scrollTop / rowHeight())));
    if (min + index !== current) {
      highlight(min + index);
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
      select(min + index);
    });
  });
  return { element, value: () => current, select };
}

interface PickerRequest {
  readonly title: string;
  readonly translate: Translate;
  readonly host: HTMLElement;
  readonly wheels: readonly WheelSpec[];
  /** Recibe el valor de cada rueda, en el orden en que se declararon. */
  onAccept(values: readonly number[]): void;
  /** Se llama al cerrar la ventana, sea cual sea el motivo (para devolver el foco). */
  onClose(): void;
}

/** Ventana modal con una o varias ruedas y los botones Cancelar / Aceptar. */
function openPicker(request: PickerRequest): void {
  const { translate: t } = request;
  const wheels = request.wheels.map(wheel);
  let backdrop: HTMLElement | null = null;
  const close = (): void => {
    backdrop?.remove();
    backdrop = null;
    request.onClose();
  };
  const accept = h(
    'button',
    {
      class: 'button button--primary',
      attrs: { type: 'button' },
      on: {
        click: () => {
          request.onAccept(wheels.map((item) => item.value()));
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
  const columns = wheels.flatMap((item, index) => [
    item.element,
    h('span', { class: 'picker__unit' }, request.wheels[index]?.unit ?? ''),
  ]);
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
        attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-label': request.title },
      },
      h('h2', { class: 'dialog__title' }, request.title),
      h(
        'div',
        { class: 'picker' },
        h('div', { class: 'picker__band', attrs: { 'aria-hidden': 'true' } }),
        ...columns,
      ),
      h('div', { class: 'dialog__actions' }, cancel, accept),
    ),
  );
  request.host.appendChild(backdrop);
  // Las posiciones solo se pueden fijar con las ruedas ya maquetadas.
  wheels.forEach((item, index) => {
    item.select(request.wheels[index]?.initial ?? 0);
  });
  wheels[0]?.element.focus();
}

export interface TimePickerOptions {
  readonly title: string;
  readonly seconds: number;
  readonly minSeconds: number;
  readonly maxSeconds: number;
  readonly translate: Translate;
  readonly host: HTMLElement;
  onSelect(seconds: number): void;
  onClose(): void;
}

/** Ventana con dos ruedas (minutos y segundos) para elegir una duración. */
export function openTimePicker(options: TimePickerOptions): void {
  const { translate: t, minSeconds, maxSeconds } = options;
  const clamp = (seconds: number): number => Math.min(maxSeconds, Math.max(minSeconds, seconds));
  const initial = clamp(Number.isFinite(options.seconds) ? options.seconds : minSeconds);
  openPicker({
    title: options.title,
    translate: t,
    host: options.host,
    wheels: [
      {
        label: t('editor.minutes'),
        unit: t('editor.minutes'),
        min: 0,
        max: Math.floor(maxSeconds / SECONDS_PER_MINUTE),
        initial: Math.floor(initial / SECONDS_PER_MINUTE),
        pad: true,
      },
      {
        label: t('editor.seconds'),
        unit: t('editor.seconds'),
        min: 0,
        max: SECONDS_PER_MINUTE - 1,
        initial: initial % SECONDS_PER_MINUTE,
        pad: true,
      },
    ],
    onAccept: ([minutes = 0, seconds = 0]) => {
      options.onSelect(clamp(minutes * SECONDS_PER_MINUTE + seconds));
    },
    onClose: () => {
      options.onClose();
    },
  });
}

export interface NumberPickerOptions {
  readonly title: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly translate: Translate;
  readonly host: HTMLElement;
  onSelect(value: number): void;
  onClose(): void;
}

/** Ventana con una rueda para elegir un número entero (rondas, series). */
export function openNumberPicker(options: NumberPickerOptions): void {
  const { min, max } = options;
  const initial = Math.min(
    max,
    Math.max(min, Number.isFinite(options.value) ? options.value : min),
  );
  openPicker({
    title: options.title,
    translate: options.translate,
    host: options.host,
    wheels: [{ label: options.title, unit: '', min, max, initial, pad: false }],
    onAccept: ([value = min]) => {
      options.onSelect(value);
    },
    onClose: () => {
      options.onClose();
    },
  });
}
