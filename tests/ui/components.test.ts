// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18n } from '../../src/i18n';
import { countField, durationField } from '../../src/ui/components/fields';
import { mountUpdatePrompt } from '../../src/ui/components/update-dialog';
import type { UpdateChannel } from '../../src/ui/context';

const { t } = new I18n('es');

beforeEach(() => {
  document.body.replaceChildren();
});

function field(onChange: (seconds: number) => void, seconds = 90): HTMLButtonElement {
  const result = durationField({
    id: 'work',
    label: 'Trabajo',
    seconds,
    minSeconds: 1,
    maxSeconds: 5999,
    translate: t,
    onChange,
  });
  document.body.appendChild(result.element);
  return document.querySelector<HTMLButtonElement>('#work')!;
}

const wheels = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.wheel')];
const dialogButton = (text: string): HTMLButtonElement =>
  [...document.querySelectorAll('.dialog button')].find(
    (item) => item.textContent === text,
  ) as HTMLButtonElement;

/** Simula deslizar una rueda hasta una fila (cada fila mide 44 px en las pruebas). */
function scrollTo(wheel: HTMLElement, value: number): void {
  wheel.scrollTop = value * 44;
  wheel.dispatchEvent(new Event('scroll'));
}

describe('campo de duración con ruedas', () => {
  it('muestra el tiempo como m:ss en un botón accesible, sin teclado numérico', () => {
    const button = field(() => undefined);
    expect(button.textContent).toBe('1:30');
    expect(button.getAttribute('aria-label')).toBe('Trabajo: 1:30');
    expect(document.querySelector('input')).toBeNull();
  });

  it('abre las ruedas en el valor actual y confirma lo elegido deslizando', () => {
    const changes: number[] = [];
    const button = field((seconds) => changes.push(seconds));
    button.click();
    const [minutes, seconds] = wheels();
    expect(minutes?.getAttribute('aria-valuenow')).toBe('1');
    expect(seconds?.getAttribute('aria-valuenow')).toBe('30');
    expect(minutes?.getAttribute('role')).toBe('spinbutton');
    scrollTo(minutes!, 3);
    scrollTo(seconds!, 45);
    expect(document.querySelector('.wheel__row--selected')).not.toBeNull();
    dialogButton('Aceptar').click();
    expect(changes).toEqual([225]);
    expect(button.textContent).toBe('3:45');
    expect(document.querySelector('.dialog')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('cancelar y Escape no cambian nada', () => {
    const changes: number[] = [];
    const button = field((seconds) => changes.push(seconds));
    button.click();
    scrollTo(wheels()[0]!, 5);
    dialogButton('Cancelar').click();
    button.click();
    document
      .querySelector('.dialog-backdrop')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('.dialog')).toBeNull();
    expect(changes).toEqual([]);
    expect(button.textContent).toBe('1:30');
  });

  it('las flechas del teclado mueven la rueda y el resultado respeta los límites', () => {
    const changes: number[] = [];
    const button = field((seconds) => changes.push(seconds), 1);
    button.click();
    const [minutes, seconds] = wheels();
    seconds!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(seconds?.getAttribute('aria-valuenow')).toBe('0');
    // 0:00 queda por debajo del mínimo (1 s): se ajusta al mínimo.
    dialogButton('Aceptar').click();
    expect(changes).toEqual([1]);
    button.click();
    const tall = wheels()[0]!;
    tall.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(tall.getAttribute('aria-valuenow')).toBe('1');
    expect(minutes?.getAttribute('aria-valuemax')).toBe('99');
  });

  it('tocar una fila la selecciona', () => {
    const changes: number[] = [];
    field((seconds) => changes.push(seconds)).click();
    wheels()[1]!.querySelectorAll<HTMLElement>('.wheel__row')[15]!.click();
    dialogButton('Aceptar').click();
    expect(changes).toEqual([75]);
  });
});

function fakeUpdates(): UpdateChannel & { release(): void; applied: number } {
  const listeners = new Set<() => void>();
  let ready = false;
  const channel = {
    applied: 0,
    available: () => ready,
    apply: () => {
      channel.applied += 1;
    },
    onChange: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    release: () => {
      ready = true;
      listeners.forEach((listener) => {
        listener();
      });
    },
  };
  return channel;
}

describe('aviso de actualización', () => {
  it('pregunta al haber versión nueva y Instalar la aplica', () => {
    const updates = fakeUpdates();
    mountUpdatePrompt({
      updates,
      translate: () => t,
      canInterrupt: () => true,
      host: document.body,
    });
    expect(document.querySelector('.dialog')).toBeNull();
    updates.release();
    expect(document.querySelector('.dialog__title')?.textContent).toBe(
      'Hay una nueva actualización',
    );
    const [cancel, install] = [...document.querySelectorAll('.dialog button')];
    expect(cancel?.textContent).toBe('Cancelar');
    expect(install?.className).toContain('button--primary');
    expect(document.activeElement).toBe(install);
    (install as HTMLElement).click();
    expect(updates.applied).toBe(1);
  });

  it('Cancelar (o Escape) lo cierra y no vuelve a salir', () => {
    const updates = fakeUpdates();
    mountUpdatePrompt({
      updates,
      translate: () => t,
      canInterrupt: () => true,
      host: document.body,
    });
    updates.release();
    (document.querySelectorAll('.dialog button')[0] as HTMLElement).click();
    expect(document.querySelector('.dialog')).toBeNull();
    window.dispatchEvent(new Event('hashchange'));
    expect(document.querySelector('.dialog')).toBeNull();
    expect(updates.applied).toBe(0);
  });

  it('Escape equivale a Cancelar', () => {
    const updates = fakeUpdates();
    mountUpdatePrompt({
      updates,
      translate: () => t,
      canInterrupt: () => true,
      host: document.body,
    });
    updates.release();
    document
      .querySelector('.dialog-backdrop')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('.dialog')).toBeNull();
  });

  it('no interrumpe un entrenamiento: espera a salir de él', () => {
    const updates = fakeUpdates();
    const busy = vi.fn(() => true);
    const stop = mountUpdatePrompt({
      updates,
      translate: () => t,
      canInterrupt: () => !busy(),
      host: document.body,
    });
    updates.release();
    expect(document.querySelector('.dialog')).toBeNull();
    busy.mockReturnValue(false);
    window.dispatchEvent(new Event('hashchange'));
    expect(document.querySelector('.dialog')).not.toBeNull();
    stop();
    expect(document.querySelector('.dialog')).toBeNull();
  });

  it('si ya hay versión nueva al montarlo, avisa de inmediato', () => {
    const updates = fakeUpdates();
    updates.release();
    mountUpdatePrompt({
      updates,
      translate: () => t,
      canInterrupt: () => true,
      host: document.body,
    });
    expect(document.querySelector('.dialog')).not.toBeNull();
  });
});

describe('campo de conteo con rueda', () => {
  function count(onChange: (value: number) => void): HTMLButtonElement {
    const result = countField({
      id: 'rounds',
      label: 'Rondas',
      value: 8,
      min: 1,
      max: 99,
      translate: t,
      onChange,
    });
    document.body.appendChild(result.element);
    return document.querySelector<HTMLButtonElement>('#rounds')!;
  }

  it('muestra el valor, abre la rueda y aplica la elección al aceptar', () => {
    const onChange = vi.fn();
    const button = count(onChange);
    expect(button.textContent).toBe('8');
    expect(button.getAttribute('aria-label')).toBe('Rondas: 8');
    button.click();
    expect(wheels()).toHaveLength(1);
    scrollTo(wheels()[0]!, 11);
    dialogButton('Aceptar').click();
    expect(onChange).toHaveBeenCalledWith(12);
    expect(button.textContent).toBe('12');
    expect(document.querySelector('.dialog')).toBeNull();
  });

  it('cancelar no cambia nada', () => {
    const onChange = vi.fn();
    const button = count(onChange);
    button.click();
    scrollTo(wheels()[0]!, 3);
    dialogButton('Cancelar').click();
    expect(onChange).not.toHaveBeenCalled();
    expect(button.textContent).toBe('8');
  });
});
