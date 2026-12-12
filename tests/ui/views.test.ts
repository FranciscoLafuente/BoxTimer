// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { encodeShare } from '../../src/application/share';
import { PRESETS } from '../helpers/presets';
import type { TimerDraft } from '../../src/domain/types';
import { createEditorView } from '../../src/ui/views/editor';
import { createHomeView } from '../../src/ui/views/home';
import { createImportView } from '../../src/ui/views/import';
import { createRunnerView } from '../../src/ui/views/runner';
import { createSettingsView } from '../../src/ui/views/settings';
import { createTestContext } from '../helpers/context';
import type { TestContext } from '../helpers/context';

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const button = (root: HTMLElement, text: string): HTMLButtonElement => {
  const found = [...root.querySelectorAll('button')].find((item) =>
    item.textContent.includes(text),
  );
  if (found === undefined) {
    throw new Error(`No se encontró el botón "${text}"`);
  }
  return found;
};
const type = (input: HTMLInputElement, value: string): void => {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
};

let env: TestContext;
beforeEach(() => {
  document.body.replaceChildren();
  env = createTestContext();
});

describe('vista de inicio', () => {
  it('muestra una pastilla por tipo, sin plantillas ni descripciones, y el estado vacío', async () => {
    const view = await createHomeView(env.ctx);
    const pills = [...view.element.querySelectorAll('.pill')];
    expect(pills.map((pill) => pill.textContent)).toEqual([
      'Intervalos',
      'EMOM',
      'AMRAP',
      'For Time',
      'Cuenta atrás',
      'Cronómetro',
    ]);
    expect(new Set(pills.map((pill) => pill.className)).size).toBe(pills.length);
    expect(view.element.querySelector('.tile__desc, .chip')).toBeNull();
    expect(view.element.textContent).not.toContain('Plantillas');
    expect(view.element.textContent).not.toContain('Nuevo temporizador');
    expect(view.element.textContent).toContain('Aún no tienes temporizadores guardados');
  });

  it('el botón de ajustes es solo un engranaje accesible', async () => {
    const view = await createHomeView(env.ctx);
    const settings = view.element.querySelector<HTMLButtonElement>('button[aria-label="Ajustes"]')!;
    expect(settings.textContent).toBe('⚙');
    settings.click();
    expect(env.navigations.at(-1)).toBe('#/ajustes');
  });

  it('una pastilla con parámetros abre su editor y el cronómetro arranca directamente', async () => {
    const view = await createHomeView(env.ctx);
    button(view.element, 'EMOM').click();
    expect(env.navigations.at(-1)).toBe('#/nuevo/emom');
    expect(env.ctx.pendingRun).toBeNull();

    button(view.element, 'Cronómetro').click();
    expect(env.navigations.at(-1)).toBe('#/ejecutar');
    expect(env.ctx.pendingRun).toEqual({ name: 'Cronómetro', config: { kind: 'stopwatch' } });
  });

  it('lista, inicia, edita y borra (en dos pasos) un temporizador guardado', async () => {
    const saved = await env.ctx.library.save({ name: 'Mi <b>WOD</b>', config: PRESETS[0]!.config });
    const view = await createHomeView(env.ctx);
    expect(view.element.querySelector('b')).toBeNull();
    expect(view.element.querySelector('.card__title')?.textContent).toBe('Mi <b>WOD</b>');

    button(view.element, 'Iniciar').click();
    expect(env.ctx.pendingRun?.name).toBe('Mi <b>WOD</b>');
    expect(env.navigations.at(-1)).toBe('#/ejecutar');

    button(view.element, 'Editar').click();
    expect(env.navigations.at(-1)).toBe(`#/editar/${saved.id}`);

    const remove = button(view.element, 'Borrar');
    remove.click();
    expect(remove.textContent).toBe('Confirmar borrado');
    expect(await env.ctx.library.list()).toHaveLength(1);
    remove.click();
    await flush();
    expect(await env.ctx.library.list()).toHaveLength(0);
    view.dispose?.();
  });

  it('comparte y avisa al copiar el enlace', async () => {
    await env.ctx.library.save({ name: 'A', config: PRESETS[0]!.config });
    const view = await createHomeView(env.ctx);
    button(view.element, 'Compartir').click();
    await flush();
    expect(view.element.textContent).toContain('Enlace copiado');
  });
});

describe('vista del editor', () => {
  it('abre un tipo nuevo, valida en vivo y arranca el entrenamiento', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'intervals' }))!;
    const rounds = view.element.querySelector<HTMLInputElement>('#field-rounds')!;
    expect(view.element.textContent).toContain('3:40');

    type(rounds, '0');
    expect(button(view.element, 'Empezar').disabled).toBe(true);
    expect(view.element.textContent).toContain('Debe estar entre 1 y 99');

    type(rounds, '2');
    expect(view.element.textContent).toContain('1:25');
    button(view.element, 'Empezar').click();
    expect(env.ctx.pendingRun?.config).toMatchObject({ kind: 'intervals', rounds: 2 });
    expect(env.navigations.at(-1)).toBe('#/ejecutar');
  });

  it('muestra flecha de volver y duración total en la misma línea, sin nombre ni títulos visibles', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'emom' }))!;
    const header = view.element.children[0]!;
    const back = header.querySelector<HTMLButtonElement>('.editor__back')!;
    expect(back.textContent).toBe('←');
    expect(back.getAttribute('aria-label')).toBe('Volver');
    expect(header.querySelector('.editor__total')?.textContent).toBe('10:10');
    expect(view.element.querySelector<HTMLElement>('.editor__save')!.hidden).toBe(true);
    expect(view.element.querySelector('.editor__kind')).toBeNull();
    const title = view.element.querySelector('h1')!;
    expect(title.className).toContain('sr-only');
  });

  it('pide el nombre solo al guardar y luego actualiza el mismo temporizador', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'amrap' }))!;
    const panel = view.element.querySelector<HTMLElement>('.editor__save')!;
    const confirm = (): HTMLButtonElement => panel.querySelector('button')!;
    button(view.element, 'Guardar').click();
    expect(panel.hidden).toBe(false);
    expect(panel.querySelector<HTMLInputElement>('#timer-name')!.value).toBe('AMRAP');
    confirm().click();
    await flush();
    expect(panel.hidden).toBe(true);
    expect(view.element.textContent).toContain('Guardado');
    button(view.element, 'Guardar').click();
    type(view.element.querySelector<HTMLInputElement>('#timer-name')!, 'Mi AMRAP');
    confirm().click();
    await flush();
    const timers = await env.ctx.library.list();
    expect(timers).toHaveLength(1);
    expect(timers[0]?.name).toBe('Mi AMRAP');
  });

  it('rechaza un nombre vacío y los botones del contador respetan los límites', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'intervals' }))!;
    button(view.element, 'Guardar').click();
    type(view.element.querySelector<HTMLInputElement>('#timer-name')!, '   ');
    const panel = view.element.querySelector<HTMLElement>('.editor__save')!;
    expect(panel.querySelector('button')!.disabled).toBe(true);
    expect(button(view.element, 'Empezar').disabled).toBe(false);
    expect(view.element.querySelector('#field-cooldownSec')).toBeNull();
    const sets = view.element.querySelector<HTMLInputElement>('#field-sets')!;
    type(sets, '99');
    view.element
      .querySelector<HTMLButtonElement>('button[aria-label^="Aumentar: Series"]')!
      .click();
    expect(sets.value).toBe('99');
  });

  it('devuelve null si el temporizador no existe', async () => {
    expect(await createEditorView(env.ctx, { name: 'edit', id: 'no-existe' })).toBeNull();
  });
});

describe('vista de importación', () => {
  const draft: TimerDraft = { name: '<img src=x onerror=alert(1)>', config: PRESETS[2]!.config };

  it('muestra el contenido como texto y solo guarda tras confirmar', async () => {
    const view = createImportView(env.ctx, encodeShare(draft));
    expect(view.element.querySelector('img')).toBeNull();
    expect(view.element.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(await env.ctx.library.list()).toHaveLength(0);
    button(view.element, 'Guardar en mis temporizadores').click();
    await flush();
    expect(await env.ctx.library.list()).toHaveLength(1);
    expect(env.navigations.at(-1)).toBe('#/');
  });

  it('descartar no guarda nada', async () => {
    const view = createImportView(env.ctx, encodeShare(draft));
    button(view.element, 'Descartar').click();
    expect(await env.ctx.library.list()).toHaveLength(0);
  });

  it('un enlace dañado muestra un error', () => {
    const view = createImportView(env.ctx, 'AAAA');
    expect(view.element.querySelector('[role="alert"]')?.textContent).toContain('no es válido');
  });
});

describe('vista de ajustes', () => {
  it('cambia opciones y las persiste en el almacén', async () => {
    const view = createSettingsView(env.ctx);
    const selects = view.element.querySelectorAll('select');
    const themeSelect = selects[selects.length - 2]!;
    themeSelect.value = 'dark';
    themeSelect.dispatchEvent(new Event('change'));
    await flush();
    expect(env.ctx.settings.value.theme).toBe('dark');
    const sound = view.element.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    sound.checked = false;
    sound.dispatchEvent(new Event('change'));
    await flush();
    expect(env.ctx.settings.value.sound).toBe(false);
    expect(view.element.textContent).toContain('0.0.0-test');
  });
});

describe('vista de ejecución', () => {
  const start = (draft: TimerDraft): HTMLElement => {
    env.ctx.pendingRun = draft;
    const view = createRunnerView(env.ctx)!;
    document.body.append(view.element);
    return view.element;
  };

  it('sin entrenamiento pendiente no hay vista', () => {
    expect(createRunnerView(env.ctx)).toBeNull();
  });

  it('empieza en "Listo", arranca la pantalla encendida y avanza con el reloj', () => {
    const element = start({ name: 'Cuenta', config: { kind: 'countdown', durationSec: 5 } });
    expect(element.querySelector('.runner__phase')?.textContent).toBe('Listo');
    expect(element.querySelector('.runner__clock')?.textContent).toBe('0:05');
    button(element, 'Empezar').click();
    expect(env.screenAwake.starts).toBe(1);
    env.clock.advance(2_000);
    env.scheduler.run();
    expect(element.querySelector('.runner__clock')?.textContent).toBe('0:03');
    expect(element.querySelector('.runner__screen')).toBeNull();
    expect(element.querySelector('.runner__name')).toBeNull();
    expect(element.querySelector<HTMLElement>('.runner__warning')?.hidden).toBe(true);
    env.clock.advance(3_000);
    env.scheduler.run();
    expect(element.querySelector('.runner__phase')?.textContent).toBe('¡Terminado!');
    expect(env.screenAwake.stops).toBeGreaterThan(0);
  });

  it('avisa si el navegador no puede mantener la pantalla encendida', () => {
    const element = start({ name: 'x', config: { kind: 'countdown', durationSec: 5 } });
    env.screenAwake.emit('unsupported');
    const warning = element.querySelector<HTMLElement>('.runner__warning')!;
    expect(warning.hidden).toBe(false);
    expect(warning.textContent).toContain('no puede mantener la pantalla encendida');
  });

  it('AMRAP cuenta rondas y For Time registra vueltas y termina a mano', () => {
    const amrap = start({ name: 'A', config: { kind: 'amrap', prepareSec: 0, durationSec: 60 } });
    button(amrap, 'Empezar').click();
    button(amrap, '+1 ronda').click();
    button(amrap, '+1 ronda').click();
    expect(amrap.querySelector('.runner__rounds')?.textContent).toBe('Rondas: 2');

    document.body.replaceChildren();
    env = createTestContext();
    const forTime = start({ name: 'F', config: { kind: 'fortime', prepareSec: 0, capSec: 0 } });
    button(forTime, 'Empezar').click();
    env.clock.advance(65_000);
    env.scheduler.run();
    button(forTime, 'Vuelta').click();
    expect(forTime.querySelector('.runner__lap')?.textContent).toBe('Vuelta 1: 1:05');
    button(forTime, 'Terminar').click();
    expect(forTime.querySelector('.runner__clock')?.textContent).toBe('1:05');
    expect(forTime.querySelector('.runner__phase')?.textContent).toBe('¡Terminado!');
  });

  it('el cronómetro cuenta hacia arriba sin límite y registra vueltas', () => {
    const element = start({ name: 'Cronómetro', config: { kind: 'stopwatch' } });
    expect(element.querySelector('.runner__clock')?.textContent).toBe('0:00');
    button(element, 'Empezar').click();
    env.clock.advance(30_000);
    env.scheduler.run();
    expect(element.querySelector('.runner__clock')?.textContent).toBe('0:30');
    button(element, 'Vuelta').click();
    expect(element.querySelector('.runner__lap')?.textContent).toBe('Vuelta 1: 0:30');
  });

  it('pausar, continuar, saltar fase y salir con confirmación', () => {
    const element = start({
      name: 'I',
      config: { kind: 'emom', prepareSec: 0, intervalSec: 30, rounds: 3 },
    });
    button(element, 'Empezar').click();
    button(element, 'Pausa').click();
    expect(element.dataset['status']).toBe('paused');
    button(element, 'Continuar').click();
    button(element, '▶▶').click();
    expect(element.querySelector('.runner__meta')?.textContent).toBe('Ronda 2 de 3');
    button(element, 'Salir').click();
    expect(env.navigations).toHaveLength(0);
    button(element, 'Confirmar salida').click();
    expect(env.navigations.at(-1)).toBe('#/');
  });

  it('Repetir devuelve al estado listo', () => {
    const element = start({ name: 'x', config: { kind: 'countdown', durationSec: 1 } });
    button(element, 'Empezar').click();
    env.clock.advance(1_500);
    env.scheduler.run();
    button(element, 'Repetir').click();
    expect(element.dataset['status']).toBe('ready');
  });
});
