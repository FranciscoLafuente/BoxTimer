import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareLink } from '../../src/infrastructure/share-link';
import { intervalScheduler, randomId, systemClock } from '../../src/infrastructure/system';

describe('shareLink', () => {
  it('usa el menú nativo de compartir si existe', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    expect(await shareLink('https://x', 'T', { share })).toBe('shared');
    expect(share).toHaveBeenCalledWith({ title: 'T', url: 'https://x' });
  });

  it('si el usuario cancela no copia nada ni informa de error', async () => {
    const writeText = vi.fn();
    const share = vi.fn().mockRejectedValue(new DOMException('cancelado', 'AbortError'));
    expect(await shareLink('u', 't', { share, writeText })).toBe('cancelled');
    expect(writeText).not.toHaveBeenCalled();
  });

  it('si compartir falla, copia al portapapeles', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const share = vi.fn().mockRejectedValue(new Error('no soportado'));
    expect(await shareLink('u', 't', { share, writeText })).toBe('copied');
    expect(writeText).toHaveBeenCalledWith('u');
  });

  it('sin APIs o con el portapapeles bloqueado devuelve failed', async () => {
    expect(await shareLink('u', 't', {})).toBe('failed');
    const writeText = vi.fn().mockRejectedValue(new Error('denegado'));
    expect(await shareLink('u', 't', { writeText })).toBe('failed');
  });
});

describe('system', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('el reloj devuelve la hora de pared', () => {
    vi.useFakeTimers();
    vi.setSystemTime(123_456);
    expect(systemClock.now()).toBe(123_456);
  });

  it('el planificador ejecuta periódicamente y se puede cancelar', () => {
    vi.useFakeTimers();
    const task = vi.fn();
    const cancel = intervalScheduler.every(100, task);
    vi.advanceTimersByTime(350);
    expect(task).toHaveBeenCalledTimes(3);
    cancel();
    vi.advanceTimersByTime(500);
    expect(task).toHaveBeenCalledTimes(3);
  });

  it('randomId genera identificadores únicos y válidos', () => {
    const ids = new Set(Array.from({ length: 50 }, () => randomId()));
    expect(ids.size).toBe(50);
    ids.forEach((id) => {
      expect(id).toMatch(/^[A-Za-z0-9-]{1,64}$/);
    });
  });
});
