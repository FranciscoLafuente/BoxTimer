import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { stubWakeLock } from './helpers';

/** Pantalla de ejecución: controles, vueltas, intervalos personalizados y ajuste sin scroll. */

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
