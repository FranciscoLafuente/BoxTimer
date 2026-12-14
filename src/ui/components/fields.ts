import { formatSeconds } from '../../domain/time';
import type { Translate } from '../../i18n';
import { openNumberPicker, openTimePicker } from './picker';
import { h, setText } from '../dom';

export interface Field {
  readonly element: HTMLElement;
  readonly setError: (message: string | null) => void;
}

interface FieldChrome {
  readonly wrapper: HTMLElement;
  readonly control: HTMLElement;
  readonly inputs: () => readonly HTMLElement[];
  readonly setError: (message: string | null) => void;
}

/** Estructura común: etiqueta, control y mensaje de error accesible. */
function fieldChrome(parts: {
  id: string;
  label: string;
  control: HTMLElement;
  variant?: 'row' | 'stacked';
  hint?: string | undefined;
}): FieldChrome {
  const { id, label, control, variant = 'row', hint } = parts;
  const labelElement = h('span', { class: 'field__label', attrs: { id: `${id}-label` } }, label);
  // El nombre y su aclaración (p. ej. «0 = sin límite») forman un bloque a la izquierda.
  const text = h(
    'span',
    { class: 'field__text' },
    labelElement,
    hint === undefined
      ? null
      : h('span', { class: 'field__hint', attrs: { id: `${id}-hint` } }, hint),
  );
  const error = h('p', {
    class: 'field__error',
    attrs: { id: `${id}-error`, role: 'alert', hidden: true },
  });
  const wrapper = h(
    'div',
    {
      class: `field field--${variant}`,
      attrs: { role: 'group', 'aria-labelledby': `${id}-label` },
    },
    text,
    control,
    error,
  );
  const inputs = (): readonly HTMLElement[] => [
    ...wrapper.querySelectorAll<HTMLElement>('input, button'),
  ];
  return {
    wrapper,
    control,
    inputs,
    setError: (message) => {
      setText(error, message ?? '');
      error.hidden = message === null;
      inputs().forEach((input) => {
        input.setAttribute('aria-invalid', String(message !== null));
        input.setAttribute('aria-describedby', `${id}-error`);
      });
    },
  };
}

export function textField(options: {
  id: string;
  label: string;
  value: string;
  maxLength: number;
  onInput(value: string): void;
}): Field {
  const input = h('input', {
    class: 'input',
    attrs: {
      id: options.id,
      type: 'text',
      value: options.value,
      maxlength: options.maxLength,
      autocomplete: 'off',
      spellcheck: false,
      'aria-label': options.label,
    },
    on: {
      input: () => {
        options.onInput(input.value);
      },
    },
  });
  const chrome = fieldChrome({
    id: options.id,
    label: options.label,
    control: input,
    variant: 'stacked',
  });
  return { element: chrome.wrapper, setError: chrome.setError };
}

/**
 * Duración en minutos y segundos. Un toque abre una ventana con ruedas para elegir el tiempo
 * deslizando arriba o abajo; informa del total en segundos.
 */
export function durationField(options: {
  id: string;
  label: string;
  hint?: string;
  seconds: number;
  minSeconds: number;
  maxSeconds: number;
  translate: Translate;
  onChange(seconds: number): void;
}): Field {
  let current = options.seconds;
  const button = h('button', {
    class: 'button duration__button',
    attrs: { id: options.id, type: 'button', 'aria-haspopup': 'dialog' },
    on: {
      click: () => {
        openTimePicker({
          title: options.label,
          seconds: current,
          minSeconds: options.minSeconds,
          maxSeconds: options.maxSeconds,
          translate: options.translate,
          host: document.body,
          onSelect: (seconds) => {
            current = seconds;
            show();
            options.onChange(seconds);
          },
          onClose: () => {
            button.focus();
          },
        });
      },
    },
  });
  const show = (): void => {
    const text = formatSeconds(current);
    setText(button, text);
    button.setAttribute('aria-label', `${options.label}: ${text}`);
  };
  show();
  const chrome = fieldChrome({
    id: options.id,
    label: options.label,
    control: button,
    hint: options.hint,
  });
  return { element: chrome.wrapper, setError: chrome.setError };
}

/**
 * Número entero (rondas, series). Igual que la duración: un toque abre una rueda para elegirlo
 * deslizando arriba o abajo.
 */
export function countField(options: {
  id: string;
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  translate: Translate;
  onChange(value: number): void;
}): Field {
  let current = options.value;
  const button = h('button', {
    class: 'button duration__button',
    attrs: { id: options.id, type: 'button', 'aria-haspopup': 'dialog' },
    on: {
      click: () => {
        openNumberPicker({
          title: options.label,
          value: current,
          min: options.min,
          max: options.max,
          translate: options.translate,
          host: document.body,
          onSelect: (value) => {
            current = value;
            show();
            options.onChange(value);
          },
          onClose: () => {
            button.focus();
          },
        });
      },
    },
  });
  const show = (): void => {
    const text = String(current);
    setText(button, text);
    button.setAttribute('aria-label', `${options.label}: ${text}`);
  };
  show();
  const chrome = fieldChrome({
    id: options.id,
    label: options.label,
    control: button,
    hint: options.hint,
  });
  return { element: chrome.wrapper, setError: chrome.setError };
}
