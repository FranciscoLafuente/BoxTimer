import { formatSeconds } from '../../domain/time';
import type { Translate } from '../../i18n';
import { openTimePicker } from './time-picker';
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
function fieldChrome(id: string, label: string, control: HTMLElement): FieldChrome {
  const labelElement = h('span', { class: 'field__label', attrs: { id: `${id}-label` } }, label);
  const error = h('p', {
    class: 'field__error',
    attrs: { id: `${id}-error`, role: 'alert', hidden: true },
  });
  const wrapper = h(
    'div',
    { class: 'field', attrs: { role: 'group', 'aria-labelledby': `${id}-label` } },
    labelElement,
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

function numberInput(id: string, ariaLabel: string, value: number, min: number): HTMLInputElement {
  return h('input', {
    class: 'input input--number',
    attrs: {
      id,
      type: 'number',
      inputmode: 'numeric',
      min,
      step: 1,
      value,
      'aria-label': ariaLabel,
      autocomplete: 'off',
    },
  });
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
  const chrome = fieldChrome(options.id, options.label, input);
  return { element: chrome.wrapper, setError: chrome.setError };
}

/**
 * Duración en minutos y segundos. Un toque abre una ventana con ruedas para elegir el tiempo
 * deslizando arriba o abajo; informa del total en segundos.
 */
export function durationField(options: {
  id: string;
  label: string;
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
  const chrome = fieldChrome(options.id, options.label, button);
  return { element: chrome.wrapper, setError: chrome.setError };
}

/** Contador entero con botones − y + grandes. */
export function countField(options: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  decreaseLabel: string;
  increaseLabel: string;
  onChange(value: number): void;
}): Field {
  const input = numberInput(options.id, options.label, options.value, options.min);
  const emit = (): void => {
    options.onChange(input.value === '' ? Number.NaN : Number(input.value));
  };
  const step = (delta: number): void => {
    const next = Math.min(options.max, Math.max(options.min, (Number(input.value) || 0) + delta));
    input.value = String(next);
    emit();
  };
  input.addEventListener('input', emit);
  const stepButton = (symbol: string, label: string, delta: number): HTMLButtonElement =>
    h(
      'button',
      {
        class: 'button button--icon',
        attrs: { type: 'button', 'aria-label': `${label}: ${options.label}` },
        on: {
          click: () => {
            step(delta);
          },
        },
      },
      symbol,
    );
  const control = h(
    'div',
    { class: 'counter' },
    stepButton('−', options.decreaseLabel, -1),
    input,
    stepButton('+', options.increaseLabel, 1),
  );
  const chrome = fieldChrome(options.id, options.label, control);
  return { element: chrome.wrapper, setError: chrome.setError };
}
