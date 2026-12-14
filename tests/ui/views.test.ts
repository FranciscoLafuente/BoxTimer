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
  const found = [...root.querySelectorAll('button')].find(
    (item) =>
      item.textContent.includes(text) || (item.getAttribute('aria-label') ?? '').startsWith(text),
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

/** Elige un número en la rueda de un campo de conteo (abre la ventana, desliza y acepta). */
function pickCount(root: HTMLElement, id: string, value: number, min = 1): void {
  root.querySelector<HTMLButtonElement>(`#${id}`)!.click();
  const wheel = document.querySelector<HTMLElement>('.wheel')!;
  wheel.scrollTop = (value - min) * 44;
  wheel.dispatchEvent(new Event('scroll'));
  [...document.querySelectorAll('button')].find((b) => b.textContent === 'Aceptar')!.click();
}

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
    expect(remove.getAttribute('aria-label')).toBe('Confirmar borrado: Mi <b>WOD</b>');
    expect(await env.ctx.library.list()).toHaveLength(1);
    remove.click();
    await flush();
    expect(await env.ctx.library.list()).toHaveLength(0);
    view.dispose?.();
  });

  it('los botones de cada tarjeta son iconos con nombre accesible y van a la izquierda', async () => {
    await env.ctx.library.save({ name: 'A', config: PRESETS[0]!.config });
    const view = await createHomeView(env.ctx);
    const groups = view.element.querySelectorAll('.card__group');
    const left = [...(groups[0]?.querySelectorAll('button') ?? [])];
    expect(left.map((item) => item.getAttribute('aria-label'))).toEqual([
      'Iniciar: A',
      'Editar: A',
      'Compartir: A',
      'Borrar: A',
    ]);
    left.forEach((item) => {
      expect(item.textContent).toBe('');
      expect(item.querySelector('svg')).not.toBeNull();
    });
  });

  it('sube y baja temporizadores; sin flechas con uno solo y sin subir el primero ni bajar el último', async () => {
    await env.ctx.library.save({ name: 'A', config: PRESETS[0]!.config });
    const alone = await createHomeView(env.ctx);
    expect(alone.element.querySelector('.card__move')).toBeNull();

    await env.ctx.library.save({ name: 'B', config: PRESETS[0]!.config });
    await env.ctx.library.save({ name: 'C', config: PRESETS[0]!.config });
    const view = await createHomeView(env.ctx);
    document.body.appendChild(view.element);
    const titles = (): (string | null | undefined)[] =>
      [...view.element.querySelectorAll('.card')].map(
        (card) => card.querySelector('.card__title')?.textContent,
      );
    const arrows = (index: number): (string | undefined)[] =>
      [
        ...(view.element.querySelectorAll('.card')[index]?.querySelectorAll('.card__move') ?? []),
      ].map((item) => (item as HTMLElement).dataset['move']);
    expect(titles()).toEqual(['C', 'B', 'A']);
    expect(arrows(0)).toEqual(['down']);
    expect(arrows(1)).toEqual(['up', 'down']);
    expect(arrows(2)).toEqual(['up']);

    button(view.element, 'Bajar: C').click();
    await flush();
    expect(titles()).toEqual(['B', 'C', 'A']);
    expect(document.activeElement).toBe(button(view.element, 'Bajar: C'));
    button(view.element, 'Subir: A').click();
    await flush();
    expect(titles()).toEqual(['B', 'A', 'C']);
    // El orden se conserva al volver a abrir la pantalla.
    const again = await createHomeView(env.ctx);
    expect([...again.element.querySelectorAll('.card__title')].map((t) => t.textContent)).toEqual([
      'B',
      'A',
      'C',
    ]);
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
    expect(view.element.textContent).toContain('3:40');
    expect(view.element.querySelector('#field-rounds')?.tagName).toBe('BUTTON');

    pickCount(view.element, 'field-rounds', 2);
    expect(view.element.textContent).toContain('1:25');
    button(view.element, 'Empezar').click();
    expect(env.ctx.pendingRun?.config).toMatchObject({ kind: 'intervals', rounds: 2 });
    expect(env.navigations.at(-1)).toBe('#/ejecutar');
  });

  it('muestra flecha de volver y duración total en la misma línea, sin nombre ni títulos visibles', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'emom' }))!;
    const header = view.element.children[0]!;
    const back = header.querySelector<HTMLButtonElement>('.editor__back')!;
    expect(back.classList.contains('button--back')).toBe(true);
    expect(back.querySelector('svg.icon')).not.toBeNull();
    expect(back.getAttribute('aria-label')).toBe('Volver');
    expect(header.querySelector('.editor__total')?.textContent).toBe('10:10');
    expect(view.element.querySelector<HTMLElement>('.editor__save')!.hidden).toBe(true);
    expect(view.element.querySelector('.editor__kind')).toBeNull();
    const title = view.element.querySelector('h1')!;
    expect(title.className).toContain('sr-only');
  });

  it('pide el nombre solo al guardar y luego actualiza el mismo temporizador', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'fortime' }))!;
    const panel = view.element.querySelector<HTMLElement>('.editor__save')!;
    const confirm = (): HTMLButtonElement => panel.querySelector('button')!;
    button(view.element, 'Guardar').click();
    expect(panel.hidden).toBe(false);
    expect(panel.querySelector<HTMLInputElement>('#timer-name')!.value).toBe('For Time');
    confirm().click();
    await flush();
    expect(panel.hidden).toBe(true);
    expect(view.element.textContent).toContain('Guardado');
    button(view.element, 'Guardar').click();
    type(view.element.querySelector<HTMLInputElement>('#timer-name')!, 'Mi WOD');
    confirm().click();
    await flush();
    const timers = await env.ctx.library.list();
    expect(timers).toHaveLength(1);
    expect(timers[0]?.name).toBe('Mi WOD');
  });

  it('rechaza un nombre vacío y la rueda de series respeta los límites', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'intervals' }))!;
    button(view.element, 'Guardar').click();
    type(view.element.querySelector<HTMLInputElement>('#timer-name')!, '   ');
    const panel = view.element.querySelector<HTMLElement>('.editor__save')!;
    expect(panel.querySelector('button')!.disabled).toBe(true);
    expect(button(view.element, 'Empezar').disabled).toBe(false);
    expect(view.element.querySelector('#field-cooldownSec')).toBeNull();
    pickCount(view.element, 'field-sets', 99);
    expect(view.element.querySelector('#field-sets')?.textContent).toBe('99');
    pickCount(view.element, 'field-sets', 500);
    expect(view.element.querySelector('#field-sets')?.textContent).toBe('99');
  });

  it('Intervalos ofrece un acceso discreto al modo personalizado', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'intervals' }))!;
    expect(view.element.querySelector('.block')).toBeNull();
    button(view.element, 'Personalizar series').click();
    expect(env.navigations.at(-1)).toBe('#/nuevo/custom');
    for (const kind of ['emom', 'fortime'] as const) {
      const other = (await createEditorView(env.ctx, { name: 'new', kind }))!;
      expect(other.element.textContent).not.toContain('Personalizar series');
    }
  });

  it('el modo personalizado edita, añade y quita series y arranca con ellas', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'custom' }))!;
    const root = view.element;
    const blocks = (): HTMLElement[] => [...root.querySelectorAll<HTMLElement>('.block')];
    expect(blocks()).toHaveLength(3);
    // El descanso tras la serie solo aparece entre series, no en la última.
    expect(blocks().map((block) => block.querySelector('[id*="blockRestSec"]') !== null)).toEqual([
      true,
      true,
      false,
    ]);
    expect(root.querySelector('.editor__total')?.textContent).toBe('21:10');

    button(root, 'Añadir serie').click();
    expect(blocks()).toHaveLength(4);
    expect(root.querySelector('.editor__total')?.textContent).not.toBe('21:10');
    root.querySelector<HTMLButtonElement>('button[aria-label="Quitar serie 4"]')!.click();
    root.querySelector<HTMLButtonElement>('button[aria-label="Quitar serie 1"]')!.click();
    expect(blocks()).toHaveLength(2);

    pickCount(root, 'field-b1-rounds', 3);
    button(root, 'Empezar').click();
    expect(env.ctx.pendingRun?.config).toEqual({
      kind: 'custom',
      prepareSec: 10,
      blocks: [
        { rounds: 3, workSec: 60, restSec: 20, blockRestSec: 40 },
        { rounds: 5, workSec: 90, restSec: 20, blockRestSec: 0 },
      ],
    });
  });

  it('duplica una serie justo detrás de ella, con el botón al otro lado de la ×', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'custom' }))!;
    const root = view.element;
    const header = root.querySelector('.block__header')!;
    expect([...header.children].map((child) => child.className.split(' ').at(-1))).toEqual([
      'block__duplicate',
      'block__title',
      'block__remove',
    ]);
    pickCount(root, 'field-b1-rounds', 7);
    root.querySelector<HTMLButtonElement>('button[aria-label="Duplicar serie 1"]')!.click();
    expect(root.querySelectorAll('.block')).toHaveLength(4);
    expect(root.querySelector('#field-b2-rounds')?.textContent).toBe('7');
    expect(root.querySelector('#field-b3-rounds')?.textContent).toBe('5');
    button(root, 'Empezar').click();
    const config = env.ctx.pendingRun?.config;
    expect(config?.kind === 'custom' && config.blocks.map((block) => block.workSec)).toEqual([
      40, 40, 60, 90,
    ]);
  });

  it('For Time pone «0 = sin límite» bajo el nombre del límite de tiempo', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'fortime' }))!;
    const text = view.element
      .querySelector('#field-capSec')!
      .closest('.field')!
      .querySelector('.field__text')!;
    expect(text.querySelector('.field__label')?.textContent).toBe('Límite de tiempo');
    expect(text.querySelector('.field__hint')?.textContent).toBe('0 = sin límite');
  });

  it('el acceso a series personalizadas es un botón con aspecto de botón', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'intervals' }))!;
    const custom = button(view.element, 'Personalizar series');
    expect(custom.classList.contains('button--ghost')).toBe(false);
    expect(custom.classList.contains('editor__customize')).toBe(true);
  });

  it('desde un personalizado nuevo la flecha vuelve a Intervalos', async () => {
    const view = (await createEditorView(env.ctx, { name: 'new', kind: 'custom' }))!;
    view.element.querySelector<HTMLButtonElement>('.editor__back')!.click();
    expect(env.navigations.at(-1)).toBe('#/nuevo/intervals');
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

  it('usa el mismo botón de volver que el editor y la pantalla de ejecución', async () => {
    const settings = createSettingsView(env.ctx).element;
    const editor = (await createEditorView(env.ctx, { name: 'new', kind: 'fortime' }))!.element;
    env.ctx.pendingRun = { name: 'x', config: { kind: 'countdown', durationSec: 5 } };
    const runner = createRunnerView(env.ctx)!.element;
    const backs = [settings, editor, runner].map((root) =>
      root.querySelector<HTMLButtonElement>('.button--back')!,
    );
    backs.forEach((back) => {
      expect(back.classList.contains('button--control')).toBe(true);
      expect(back.querySelector('path')?.getAttribute('d')).toBe(
        backs[0]!.querySelector('path')?.getAttribute('d'),
      );
    });
    backs[0]!.click();
    expect(env.navigations.at(-1)).toBe('#/');
  });

  it('elige el tipo de sonido y lo hace sonar al momento', async () => {
    let previews = 0;
    env.ctx.previewSound = () => {
      previews += 1;
    };
    const view = createSettingsView(env.ctx);
    const style = view.element.querySelectorAll('select')[0]!;
    expect([...style.options].map((option) => option.textContent)).toEqual([
      'Bocina',
      'Bocina de barco',
      'Campana de boxeo',
      'Cerdo',
      'Grito',
    ]);
    style.value = 'boxingBell';
    style.dispatchEvent(new Event('change'));
    await flush();
    expect(env.ctx.settings.value.soundStyle).toBe('boxingBell');
    expect(previews).toBe(1);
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
    // La pantalla sigue encendida tras terminar: la app la mantiene mientras esté en primer plano.
    expect(env.screenAwake.stops).toBe(0);
  });

  it('avisa si el navegador no puede mantener la pantalla encendida', () => {
    const element = start({ name: 'x', config: { kind: 'countdown', durationSec: 5 } });
    env.screenAwake.emit('unsupported');
    const warning = element.querySelector<HTMLElement>('.runner__warning')!;
    expect(warning.hidden).toBe(false);
    expect(warning.textContent).toContain('no puede mantener la pantalla encendida');
  });

  it('Intervalos muestra series a la izquierda y rondas a la derecha, con su etiqueta', () => {
    const element = start({
      name: 'Tabata',
      config: {
        kind: 'intervals',
        prepareSec: 10,
        workSec: 20,
        restSec: 10,
        rounds: 8,
        sets: 2,
        setRestSec: 30,
        cooldownSec: 0,
      },
    });
    const boxes = [...element.querySelectorAll('.runner__counter')];
    expect(boxes.map((box) => box.className.includes('--sets'))).toEqual([true, false]);
    expect(boxes.map((box) => box.textContent)).toEqual(['2Series restantes', '8Rondas restantes']);
    button(element, 'Empezar').click();
    env.clock.advance(10_000 + 20_000 + 10_000);
    env.scheduler.run();
    // Segunda ronda de la primera serie.
    expect(
      element.querySelector('.runner__counter--sets .runner__counter-value')?.textContent,
    ).toBe('2');
    expect(
      element.querySelector('.runner__counter:not(.runner__counter--sets) .runner__counter-value')
        ?.textContent,
    ).toBe('7');
    expect(element.querySelector('.runner__marks')).toBeNull();
  });

  it('una sola serie oculta el contador de series y For Time no usa contadores', () => {
    const one = start({
      name: 'T',
      config: {
        kind: 'intervals',
        prepareSec: 0,
        workSec: 20,
        restSec: 10,
        rounds: 3,
        sets: 1,
        setRestSec: 0,
        cooldownSec: 0,
      },
    });
    expect(one.querySelector<HTMLElement>('.runner__counter--sets')?.hidden).toBe(true);
    document.body.replaceChildren();
    const lap = start({ name: 'F', config: { kind: 'fortime', prepareSec: 0, capSec: 0 } });
    expect(lap.querySelector('.runner__counter')).toBeNull();
  });

  it('For Time registra vueltas y termina a mano', () => {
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

  it('en marcha solo hay iconos de stop y pausa/play: sin flechas ni «Salir»', () => {
    const element = start({
      name: 'I',
      config: { kind: 'emom', prepareSec: 0, intervalSec: 30, rounds: 3 },
    });
    button(element, 'Empezar').click();
    const controls = (): HTMLButtonElement[] => [
      ...element.querySelectorAll<HTMLButtonElement>('.runner__controls button'),
    ];
    expect(controls().map((item) => item.getAttribute('aria-label'))).toEqual([
      'Terminar',
      'Pausa',
    ]);
    expect(controls().every((item) => item.textContent === '' && item.querySelector('svg'))).toBe(
      true,
    );
    expect(element.textContent).not.toContain('▶▶');
    expect(element.querySelector('.runner__mark')).toBeNull();
    button(element, 'Pausa').click();
    expect(element.dataset['status']).toBe('paused');
    expect(controls()[1]?.getAttribute('aria-label')).toBe('Continuar');
    button(element, 'Continuar').click();
    expect(element.dataset['status']).toBe('running');
    button(element, 'Terminar').click();
    button(element, 'Salir').click();
    expect(env.navigations.at(-1)).toBe('#/');
  });

  it('el «+» de vuelta solo se ve con el tiempo corriendo y no cambia el pie de sitio', () => {
    const element = start({ name: 'F', config: { kind: 'fortime', prepareSec: 5, capSec: 0 } });
    const mark = element.querySelector<HTMLButtonElement>('.runner__mark')!;
    expect(mark.getAttribute('aria-label')).toBe('Vuelta');
    expect(mark.hidden).toBe(true);
    button(element, 'Empezar').click();
    expect(mark.hidden).toBe(true);
    env.clock.advance(6_000);
    env.scheduler.run();
    expect(mark.hidden).toBe(false);
    const footer = element.querySelector('.runner__footer');
    mark.click();
    mark.click();
    expect(element.querySelector('.runner__footer')).toBe(footer);
    expect(element.querySelectorAll('.runner__lap')).toHaveLength(2);
    button(element, 'Pausa').click();
    expect(mark.hidden).toBe(true);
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
