import { describe, expect, it } from 'vitest';
import {
  MAX_SHARE_PAYLOAD_LENGTH,
  buildShareUrl,
  decodeShare,
  encodeShare,
} from '../../src/application/share';
import { PRESETS } from '../../src/domain/presets';
import { bytesToBase64Url, jsonToPayload as toPayload } from '../helpers/base64';

const draft = { name: 'Año Ñ 💪', config: PRESETS[0]!.config };

describe('compartir por enlace', () => {
  it('codifica y decodifica (ida y vuelta) con caracteres Unicode', () => {
    const result = decodeShare(encodeShare(draft));
    expect(result).toEqual({ ok: true, value: draft });
  });

  it('genera un payload apto para URL (base64url, sin relleno)', () => {
    expect(encodeShare(draft)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('construye la URL con el fragmento y descarta el fragmento previo', () => {
    const url = buildShareUrl('https://example.com/app/#/otra', draft);
    expect(url.startsWith('https://example.com/app/#/importar/')).toBe(true);
    expect(url.match(/#/g)).toHaveLength(1);
  });

  it.each(['', '!!!', 'a b', '<script>', 'aGVsbG8='])(
    'rechaza payload malformado: %j',
    (payload) => {
      expect(decodeShare(payload).ok).toBe(false);
    },
  );

  it('rechaza payloads demasiado largos', () => {
    expect(decodeShare('a'.repeat(MAX_SHARE_PAYLOAD_LENGTH + 1)).ok).toBe(false);
  });

  it('rechaza JSON de otra versión o sin versión', () => {
    expect(decodeShare(toPayload({ name: 'x', config: draft.config })).ok).toBe(false);
    expect(decodeShare(toPayload({ v: 2, name: 'x', config: draft.config })).ok).toBe(false);
  });

  it('rechaza configuraciones fuera de rango aunque el JSON sea correcto', () => {
    const payload = toPayload({
      v: 1,
      name: 'x',
      config: { ...draft.config, rounds: 1_000_000 },
    });
    expect(decodeShare(payload).ok).toBe(false);
  });

  it('rechaza UTF-8 inválido', () => {
    expect(decodeShare(bytesToBase64Url(new Uint8Array([0xff, 0xfe, 0xfd]))).ok).toBe(false);
  });

  it('sanea el nombre recibido', () => {
    const payload = toPayload({ v: 1, name: 'Hola\u202E\u0000 mundo', config: draft.config });
    const result = decodeShare(payload);
    expect(result.ok && result.value.name).toBe('Hola mundo');
  });
});
