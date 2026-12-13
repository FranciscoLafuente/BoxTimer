import { describe, expect, it } from 'vitest';
import { SOUND_STYLES } from '../src/application/settings';
import { sampleNameFor } from '../src/infrastructure/sound-styles';

/** Cada estilo del menú necesita su grabación, y no debe sobrar ninguna (nombre mal escrito). */
describe('public/sounds', () => {
  const files = Object.keys(import.meta.glob('../public/sounds/*', { eager: true, query: '?url' }));

  it('contiene exactamente una grabación mp3 por estilo de sonido', () => {
    const expected = SOUND_STYLES.map((style) => `../public/sounds/${sampleNameFor(style)}.mp3`);
    expect([...files].sort()).toEqual([...expected].sort());
  });
});
