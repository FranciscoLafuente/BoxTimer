import { expect, test } from '@playwright/test';
import { pickCount, stubWakeLock, toPayload, watchConsole } from './helpers';

test('flujo completo: tipo, validación, ejecución, pausa y salida', async ({ page }) => {
  const problems = watchConsole(page);
  await stubWakeLock(page, 'granted');
  await page.goto('/');
  await expect(page.locator('.pill')).toHaveCount(5);
  await expect(page.getByText('Plantillas')).toHaveCount(0);
  await page.getByRole('button', { name: 'Intervalos', exact: true }).click();
  await expect(page.locator('.editor__total')).toHaveText('3:40');

  // Las rondas se eligen con rueda, como el tiempo: no hay teclado ni valores inválidos.
  await expect(page.locator('#field-rounds')).toHaveText('5');
  await pickCount(page, 'field-rounds', 8);
  await expect(page.locator('#field-rounds')).toHaveText('8');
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
  await page.goto('/#/nuevo/fortime');
  // El nombre no aparece hasta pulsar «Guardar».
  await expect(page.locator('#timer-name')).toBeHidden();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.locator('#timer-name')).toBeFocused();
  await page.locator('#timer-name').fill('Mi WOD');
  await page.locator('.editor__save').getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Guardado')).toBeVisible();
  await page.goto('/#/');
  await page.reload();
  await expect(page.locator('.card__title')).toHaveText(['Mi WOD', 'Tabata']);
});

test('un enlace compartido se muestra como texto y solo se guarda tras confirmar', async ({
  page,
}) => {
  const problems = watchConsole(page);
  const payload = await page.evaluate(
    (value) => value,
    toPayload({
      v: 1,
      name: 'WOD <img src=x onerror=alert(1)>',
      config: { kind: 'fortime', prepareSec: 10, capSec: 720 },
    }),
  );
  await page.goto(`/#/importar/${payload}`);
  await expect(page.getByText('Temporizador compartido')).toBeVisible();
  await expect(page.locator('img')).toHaveCount(0);
  await expect(page.locator('.card')).toContainText('<img src=x onerror=alert(1)>');
  await page.getByRole('button', { name: 'Guardar en mis temporizadores' }).click();
  await expect(page.locator('.card__title')).toHaveText([
    'WOD <img src=x onerror=alert(1)>',
    'Tabata',
  ]);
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

test('el tiempo se elige con ruedas deslizantes, sin teclado', async ({ page }) => {
  await page.goto('/#/nuevo/countdown');
  const field = page.getByRole('button', { name: /^Duración: / });
  await expect(field).toHaveText('1:00');
  await field.click();
  const minutes = page.locator('.wheel').nth(0);
  const seconds = page.locator('.wheel').nth(1);
  // Se desliza de verdad: scroll-snap deja la fila elegida en el centro.
  await minutes.evaluate((wheel) => {
    wheel.scrollTop = 4 * (wheel.querySelector('.wheel__row')?.getBoundingClientRect().height ?? 0);
  });
  await seconds.evaluate((wheel) => {
    wheel.scrollTop =
      25 * (wheel.querySelector('.wheel__row')?.getBoundingClientRect().height ?? 0);
  });
  await expect(minutes).toHaveAttribute('aria-valuenow', '4');
  await expect(seconds).toHaveAttribute('aria-valuenow', '25');
  await page.getByRole('button', { name: 'Aceptar' }).click();
  await expect(field).toHaveText('4:25');
  await expect(page.locator('.editor__total')).toHaveText('4:25');
});

test('Mis temporizadores: iconos a la izquierda, flechas a la derecha y todo cabe', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/#/nuevo/countdown');
  for (const name of ['Uno', 'Dos', 'Tres']) {
    await page.getByRole('button', { name: 'Guardar' }).click();
    await page.locator('#timer-name').fill(name);
    await page.locator('.editor__save').getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Guardado')).toBeVisible();
    await page.goto('/#/');
    await page.goto('/#/nuevo/countdown');
  }
  await page.goto('/#/');
  await expect(page.locator('.card__title')).toHaveText(['Tres', 'Dos', 'Uno', 'Tabata']);
  const cards = page.locator('.card');
  await expect(cards.nth(0).locator('.card__move')).toHaveCount(1);
  await expect(cards.nth(1).locator('.card__move')).toHaveCount(2);
  await expect(cards.nth(2).locator('.card__move')).toHaveCount(2);
  await expect(cards.nth(3).locator('.card__move')).toHaveCount(1);
  for (let index = 0; index < 4; index += 1) {
    const card = cards.nth(index);
    const [box, first, last] = await Promise.all([
      card.boundingBox(),
      card.locator('.card__group').first().boundingBox(),
      card.locator('.card__group').last().boundingBox(),
    ]);
    if (box === null || first === null || last === null) {
      throw new Error('La tarjeta no se ha maquetado');
    }
    expect(first.x).toBeLessThan(last.x);
    expect(last.x + last.width).toBeLessThanOrEqual(box.x + box.width);
  }
  await page.getByRole('button', { name: 'Bajar: Tres' }).click();
  await expect(page.locator('.card__title')).toHaveText(['Dos', 'Tres', 'Uno', 'Tabata']);
  await page.reload();
  await expect(page.locator('.card__title')).toHaveText(['Dos', 'Tres', 'Uno', 'Tabata']);
});

test('Tabata viene de serie como un temporizador más y no vuelve si se borra', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.locator('.card__title')).toHaveText(['Tabata']);
  await page.getByRole('button', { name: 'Editar: Tabata' }).click();
  await expect(page.locator('.editor__total')).toHaveText('4:00');
  await expect(page.locator('#field-rounds')).toHaveText('8');
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Borrar: Tabata' }).click();
  await page.locator('.card .button--danger').click();
  await expect(page.locator('.card')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.card')).toHaveCount(0);
});

test('el manifiesto conserva la barra de estado y de navegación y usa el fondo oscuro', async ({
  request,
}) => {
  const response = await request.get('/manifest.webmanifest');
  const manifest = (await response.json()) as {
    display: string;
    background_color: string;
    icons: { purpose?: string }[];
  };
  expect(manifest.display).toBe('standalone');
  expect(manifest.background_color).toBe('#0b0f14');
  expect(manifest.icons.map((icon) => icon.purpose)).toEqual(['any', 'any']);
});

test('los iconos de la app tienen fondo transparente (PNG con canal alfa)', async ({ page }) => {
  await page.goto('/');
  for (const file of ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) {
    // Byte 25 de la cabecera IHDR: tipo de color; 6 = RGBA.
    const colorType = await page.evaluate(
      async (url) => new Uint8Array(await (await fetch(url)).arrayBuffer())[25],
      `/icons/${file}`,
    );
    expect(colorType, file).toBe(6);
  }
});
