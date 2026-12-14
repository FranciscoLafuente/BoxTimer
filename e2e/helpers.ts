import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/** Recoge errores de consola y violaciones de CSP durante cada prueba. */
export function watchConsole(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      problems.push(message.text());
    }
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return problems;
}

export type WakeLockMode = 'granted' | 'denied' | 'unsupported';

/**
 * Sustituye la Screen Wake Lock API por una simulada. Así la prueba no depende de que el
 * Chromium del CI (sin pantalla real) conceda o no el bloqueo, y se comprueban los tres casos.
 */
export async function stubWakeLock(page: Page, mode: WakeLockMode): Promise<void> {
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

export function toPayload(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/** Elige un número desplazando de verdad la rueda de un campo de conteo (Rondas, Series…). */
export async function pickCount(page: Page, id: string, value: number, min = 1): Promise<void> {
  await page.locator(`#${id}`).click();
  const wheel = page.locator('.wheel').first();
  await wheel.evaluate((element, steps) => {
    element.scrollTop =
      steps * (element.querySelector('.wheel__row')?.getBoundingClientRect().height ?? 0);
  }, value - min);
  await expect(wheel).toHaveAttribute('aria-valuenow', String(value));
  await page.getByRole('button', { name: 'Aceptar' }).click();
}
