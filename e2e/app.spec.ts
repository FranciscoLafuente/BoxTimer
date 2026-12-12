import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Recoge errores de consola y violaciones de CSP durante cada prueba. */
function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      problems.push(message.text());
    }
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return problems;
}

type WakeLockMode = 'granted' | 'denied' | 'unsupported';

/**
 * Sustituye la Screen Wake Lock API por una simulada. Así la prueba no depende de que el
 * Chromium del CI (sin pantalla real) conceda o no el bloqueo, y se comprueban los tres casos.
 */
async function stubWakeLock(page: Page, mode: WakeLockMode): Promise<void> {
  await page.addInitScript((wakeLockMode: WakeLockMode) => {
    if (wakeLockMode === 'unsupported') {
      Reflect.deleteProperty(Navigator.prototype, 'wakeLock');
      Reflect.deleteProperty(navigator, 'wakeLock');
      return;
    }
    const wakeLock = {
      request: () =>
        wakeLockMode === 'denied'
          ? Promise.reject(new DOMException('Denegado', 'NotAllowedError'))
          : Promise.resolve({
              release: () => Promise.resolve(),
              addEventListener: () => undefined,
            }),
    };
    Object.defineProperty(navigator, 'wakeLock', { value: wakeLock, configurable: true });
  }, mode);
}

function toPayload(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

test('flujo completo: tipo, validación, ejecución, pausa y salida', async ({ page }) => {
  const problems = watchConsole(page);
  await stubWakeLock(page, 'granted');
  await page.goto('/');
  await expect(page.locator('.pill')).toHaveCount(6);
  await expect(page.getByText('Plantillas')).toHaveCount(0);
  await page.getByRole('button', { name: 'Intervalos', exact: true }).click();
  await expect(page.locator('.editor__total')).toHaveText('3:40');

  await page.locator('#field-rounds').fill('0');
  await expect(page.getByRole('button', { name: 'Empezar' })).toBeDisabled();
  await expect(page.getByText('Debe estar entre 1 y 99')).toBeVisible();
  await page.locator('#field-rounds').fill('8');
  await expect(page.getByRole('button', { name: 'Empezar' })).toBeEnabled();

  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await expect(page.locator('.runner')).toHaveAttribute('data-phase', 'prepare');
  await expect(page.locator('.runner__clock')).toHaveText(/0:0[6-9]/);
  // Sin etiquetas superfluas durante el entrenamiento: ni título ni «pantalla encendida».
  await expect(page.locator('.runner__name')).toHaveCount(0);
  await expect(page.locator('.runner__screen')).toHaveCount(0);
  await expect(page.locator('.runner__warning')).toBeHidden();

  await page.getByRole('button', { name: 'Pausa' }).click();
  const frozen = await page.locator('.runner__clock').textContent();
  await page.waitForTimeout(1300);
  await expect(page.locator('.runner__clock')).toHaveText(frozen ?? '');
  await page.getByRole('button', { name: 'Continuar' }).click();

  // En marcha solo hay stop y pausa: ni flechas para saltar fases ni «Salir».
  await expect(page.locator('.runner__controls button')).toHaveCount(2);
  await expect(page.getByRole('button', { name: '▶▶' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Salir' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Terminar' }).click();
  await expect(page.locator('.runner__phase')).toHaveText('¡Terminado!');
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByRole('heading', { name: 'BoxTimer' })).toBeVisible();
  expect(problems).toEqual([]);
});

test.describe('con el sistema en modo claro', () => {
  test.use({ colorScheme: 'light' });

  test('inicio y editor se ven en oscuro, centrados y con la duración arriba', async ({ page }) => {
    const background = (): Promise<string> =>
      page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await page.goto('/');
    expect(await background()).toBe('rgb(11, 15, 20)');
    await expect(page.getByText('Nuevo temporizador')).toHaveCount(0);

    await page.getByRole('button', { name: 'Intervalos', exact: true }).click();
    expect(await background()).toBe('rgb(11, 15, 20)');
    // El título sigue en el DOM para lectores de pantalla, pero no ocupa espacio visible.
    const heading = await page.locator('h1.sr-only').boundingBox();
    expect(heading?.width).toBeLessThanOrEqual(1);
    expect(heading?.height).toBeLessThanOrEqual(1);
    await expect(page.locator('.editor__total')).toHaveText('3:40');

    const geometry = await page.evaluate(() => {
      const box = (selector: string): DOMRect => {
        const element = document.querySelector(selector);
        if (element === null) {
          throw new Error(`No existe ${selector}`);
        }
        return element.getBoundingClientRect();
      };
      const total = box('.editor__total');
      const field = box('.editor .field');
      return {
        viewport: window.innerWidth,
        fieldWidth: field.width,
        fieldCenter: field.left + field.width / 2,
        totalCenter: total.left + total.width / 2,
        totalAboveFields: total.bottom <= field.top,
      };
    });
    expect(geometry.fieldWidth).toBeLessThanOrEqual(19 * 16 + 1);
    expect(Math.abs(geometry.fieldCenter - geometry.viewport / 2)).toBeLessThan(2);
    expect(Math.abs(geometry.totalCenter - geometry.viewport / 2)).toBeLessThan(2);
    expect(geometry.totalAboveFields).toBe(true);
  });
});

test('avisa en pantalla si no se puede mantener la pantalla encendida', async ({ page }) => {
  for (const mode of ['denied', 'unsupported'] as const) {
    await stubWakeLock(page, mode);
    await page.goto('/');
    await page.getByRole('button', { name: 'Cuenta atrás' }).click();
    await page.getByRole('button', { name: 'Empezar' }).click();
    await page.getByRole('button', { name: 'Empezar' }).click();
    await expect(page.locator('.runner__warning')).toBeVisible();
  }
});

test('guarda un temporizador y sobrevive a recargar la página', async ({ page }) => {
  await page.goto('/#/nuevo/amrap');
  // El nombre no aparece hasta pulsar «Guardar».
  await expect(page.locator('#timer-name')).toBeHidden();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('#timer-name')).toBeFocused();
  await page.locator('#timer-name').fill('Mi AMRAP');
  await page.locator('.editor__save').getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Guardado')).toBeVisible();
  await page.goto('/#/');
  await page.reload();
  await expect(page.locator('.card')).toContainText('Mi AMRAP');
});

test('AMRAP cuenta rondas y el cronómetro registra vueltas y termina', async ({ page }) => {
  await page.goto('/#/nuevo/amrap');
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  // Durante la preparación todavía no se pueden contar rondas: el «+» no se ve.
  await expect(page.getByRole('button', { name: '+1 ronda' })).toBeHidden();
  await expect(page.locator('.runner__rounds')).toHaveText('Rondas: 0');

  // El cronómetro no tiene parámetros: la pastilla abre directamente la pantalla de ejecución.
  await page.goto('/');
  await page.getByRole('button', { name: 'Cronómetro' }).click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.waitForTimeout(1100);
  await page.getByRole('button', { name: 'Vuelta' }).click();
  await expect(page.locator('.runner__lap').first()).toContainText('Vuelta 1');
  await page.getByRole('button', { name: 'Terminar' }).click();
  await expect(page.locator('.runner__phase')).toHaveText('¡Terminado!');
});

test('stop a la izquierda y play a la derecha; «+» abajo a la derecha y las vueltas no mueven el reloj', async ({
  page,
}) => {
  await stubWakeLock(page, 'granted');
  const boxes = (): Promise<Record<'clock' | 'stop' | 'play' | 'mark', DOMRect>> =>
    page.evaluate(() => {
      const box = (selector: string): DOMRect => {
        const element = document.querySelector(selector);
        if (element === null) {
          throw new Error(`No existe ${selector}`);
        }
        return element.getBoundingClientRect().toJSON() as DOMRect;
      };
      return {
        clock: box('.runner__clock'),
        stop: box('.runner__controls button:first-child'),
        play: box('.runner__controls button:last-child'),
        mark: box('.runner__mark'),
      };
    });
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByRole('button', { name: 'Cronómetro', exact: true }).click();
    await page.getByRole('button', { name: 'Empezar' }).click();
    await expect(page.getByRole('button', { name: 'Vuelta' })).toBeVisible();
    const before = await boxes();
    expect(before.stop.right).toBeLessThan(before.play.left);
    expect(before.mark.right).toBeGreaterThan(viewport.width - 100);
    expect(before.mark.bottom).toBeGreaterThan(viewport.height - 100);
    if (viewport.width > viewport.height) {
      // Horizontal: stop y play en las esquinas superiores.
      expect(before.stop.left).toBeLessThan(40);
      expect(before.play.right).toBeGreaterThan(viewport.width - 40);
      expect(before.play.top).toBeLessThan(40);
    } else {
      // Vertical: bajo el reloj.
      expect(before.stop.top).toBeGreaterThan(before.clock.bottom);
    }
    for (let lap = 0; lap < 4; lap += 1) {
      await page.getByRole('button', { name: 'Vuelta' }).click();
    }
    await expect(page.locator('.runner__lap')).toHaveCount(3);
    const after = await boxes();
    expect(after.clock.top).toBe(before.clock.top);
    await page.getByRole('button', { name: 'Pausa' }).click();
    await expect(page.getByRole('button', { name: 'Vuelta' })).toBeHidden();
  }
});

test('intervalos personalizados: desde Intervalos, con series distintas', async ({ page }) => {
  await page.goto('/#/nuevo/intervals');
  await expect(page.locator('.block')).toHaveCount(0);
  await page.getByRole('button', { name: /Personalizar series/ }).click();
  await expect(page.locator('.block')).toHaveCount(3);
  await expect(page.locator('.editor__total')).toHaveText('21:10');
  await page.getByRole('button', { name: /Añadir serie/ }).click();
  await expect(page.locator('.block')).toHaveCount(4);
  await page.getByRole('button', { name: 'Quitar serie 4' }).click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await page.getByRole('button', { name: 'Empezar' }).click();
  await expect(page.locator('.runner__sub')).toContainText('Quedan');
});

const VIEWPORTS = [
  { name: 'vertical pequeño', width: 360, height: 640 },
  { name: 'vertical', width: 390, height: 844 },
  { name: 'horizontal', width: 844, height: 390 },
  { name: 'horizontal pequeño', width: 667, height: 375 },
  { name: 'horizontal Android', width: 915, height: 412 },
];

/** Nada se sale de la pantalla ni obliga a hacer scroll (página, ejecución, reloj y botones). */
async function expectFitsScreen(page: Page, context: string): Promise<void> {
  const overflow = await page.evaluate(() => {
    const root = document.documentElement;
    const outside = (selector: string): number => {
      const element = document.querySelector(selector);
      if (element === null) {
        return 0;
      }
      const box = element.getBoundingClientRect();
      return Math.max(
        box.bottom - window.innerHeight,
        box.right - window.innerWidth,
        -box.top,
        -box.left,
        0,
      );
    };
    return {
      pageX: root.scrollWidth - root.clientWidth,
      pageY: root.scrollHeight - root.clientHeight,
      runner: (document.querySelector('.runner')?.scrollHeight ?? 0) - window.innerHeight,
      clock: outside('.runner__clock'),
      controls: outside('.runner__controls'),
    };
  });
  expect(overflow.pageX, `${context}: scroll horizontal`).toBeLessThanOrEqual(0);
  expect(overflow.pageY, `${context}: scroll vertical`).toBeLessThanOrEqual(0);
  expect(overflow.runner, `${context}: contenido más alto que la pantalla`).toBeLessThanOrEqual(0);
  expect(overflow.clock, `${context}: reloj fuera de pantalla`).toBeLessThanOrEqual(1);
  expect(overflow.controls, `${context}: botones fuera de pantalla`).toBeLessThanOrEqual(1);
}

async function openRunner(page: Page, pill: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: pill, exact: true }).click();
  if (pill !== 'Cronómetro') {
    await page.getByRole('button', { name: 'Empezar' }).click();
  }
  await page.locator('.runner').waitFor();
}

for (const viewport of VIEWPORTS) {
  test(`la ejecución cabe sin scroll en ${viewport.name} (${viewport.width}×${viewport.height})`, async ({
    page,
  }) => {
    await stubWakeLock(page, 'denied'); // el aviso es el caso con más contenido
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    for (const pill of ['Intervalos', 'EMOM', 'AMRAP', 'For Time', 'Cuenta atrás', 'Cronómetro']) {
      await openRunner(page, pill);
      await expectFitsScreen(page, `${pill} listo`);
      await page.getByRole('button', { name: 'Empezar' }).click();
      await expectFitsScreen(page, `${pill} en marcha`);
      if (pill === 'For Time' || pill === 'Cronómetro') {
        for (let lap = 0; lap < 6; lap += 1) {
          await page.getByRole('button', { name: 'Vuelta' }).click();
        }
        await expectFitsScreen(page, `${pill} con vueltas`);
        await page.getByRole('button', { name: 'Terminar' }).click();
        await expectFitsScreen(page, `${pill} terminado`);
      }
    }
  });
}

test('un enlace compartido se muestra como texto y solo se guarda tras confirmar', async ({
  page,
}) => {
  const problems = watchConsole(page);
  const payload = await page.evaluate(
    (value) => value,
    toPayload({
      v: 1,
      name: 'WOD <img src=x onerror=alert(1)>',
      config: { kind: 'amrap', prepareSec: 10, durationSec: 720 },
    }),
  );
  await page.goto(`/#/importar/${payload}`);
  await expect(page.getByText('Temporizador compartido')).toBeVisible();
  await expect(page.locator('img')).toHaveCount(0);
  await expect(page.locator('.card')).toContainText('<img src=x onerror=alert(1)>');
  await page.getByRole('button', { name: 'Guardar en mis temporizadores' }).click();
  await expect(page.locator('.card')).toHaveCount(1);
  expect(problems).toEqual([]);
});

test('un enlace dañado muestra un error y no rompe la app', async ({ page }) => {
  await page.goto('/#/importar/AAAA');
  await expect(page.getByText('El enlace no es válido')).toBeVisible();
});

test('cambia de idioma sin recargar', async ({ page }) => {
  await page.goto('/#/ajustes');
  await page.locator('select').last().selectOption('en');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
});

test('la CSP de producción está activa y no hay violaciones', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Refused to/.test(message.text())) {
      violations.push(message.text());
    }
  });
  await page.goto('/');
  const csp = await page
    .locator('meta[http-equiv="Content-Security-Policy"]')
    .getAttribute('content');
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("script-src 'self'");
  expect(violations).toEqual([]);
});

test('funciona sin conexión gracias al service worker', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'BoxTimer' })).toBeVisible();
});
