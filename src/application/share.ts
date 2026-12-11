import { parseTimerDraft } from '../domain/validation';
import type { Result } from '../domain/validation';
import type { TimerDraft } from '../domain/types';

/**
 * Compartir un temporizador como enlace: la configuración viaja en el fragmento (#),
 * que el navegador nunca envía a ningún servidor. Al abrirlo se valida como cualquier
 * otra entrada no confiable y el usuario debe confirmar antes de guardarlo.
 */

const PAYLOAD_VERSION = 1;
export const MAX_SHARE_PAYLOAD_LENGTH = 2048;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;

const invalid = (): Result<never> => ({
  ok: false,
  issues: [{ field: 'share', code: 'invalidShape' }],
});

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function fromBase64Url(payload: string): Uint8Array {
  const padded = payload
    .replaceAll('-', '+')
    .replaceAll('_', '/')
    .padEnd(Math.ceil(payload.length / 4) * 4, '=');
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function encodeShare(draft: TimerDraft): string {
  const json = JSON.stringify({ v: PAYLOAD_VERSION, name: draft.name, config: draft.config });
  return toBase64Url(new TextEncoder().encode(json));
}

function parseJson(payload: string): unknown {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(fromBase64Url(payload));
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function decodeShare(payload: string): Result<TimerDraft> {
  if (payload.length === 0 || payload.length > MAX_SHARE_PAYLOAD_LENGTH) {
    return invalid();
  }
  if (!BASE64URL_PATTERN.test(payload)) {
    return invalid();
  }
  const data = parseJson(payload);
  const isVersioned =
    typeof data === 'object' &&
    data !== null &&
    Object.hasOwn(data, 'v') &&
    (data as Record<string, unknown>)['v'] === PAYLOAD_VERSION;
  return isVersioned ? parseTimerDraft(data) : invalid();
}

export const SHARE_ROUTE = '#/importar/';

export function buildShareUrl(pageUrl: string, draft: TimerDraft): string {
  const base = pageUrl.split('#')[0] ?? pageUrl;
  return `${base}${SHARE_ROUTE}${encodeShare(draft)}`;
}
