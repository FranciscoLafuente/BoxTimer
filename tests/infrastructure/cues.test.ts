import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, SOUND_STYLES } from '../../src/application/settings';
import type { Settings } from '../../src/application/settings';
import type { Cue } from '../../src/domain/cues';
import type { Phase, PhaseKind } from '../../src/domain/types';
import { I18n } from '../../src/i18n';
import { spokenTextFor, tonesFor, vibrationFor } from '../../src/infrastructure/cue-presentation';
import { DeviceCuePlayer } from '../../src/infrastructure/device-cues';

const phase = (kind: PhaseKind, round = 0): Phase => ({
  kind,
  durationMs: 1000,
  direction: 'down',
  round,
  totalRounds: round,
  set: 0,
  totalSets: 0,
});
const start = (kind: PhaseKind, round = 0): Cue => ({
  type: 'phaseStart',
  phase: phase(kind, round),
});
const tick: Cue = { type: 'countdownTick', secondsLeft: 2 };
const finish: Cue = { type: 'finish' };
const { t } = new I18n('es');

describe('presentación de avisos', () => {
  it('cada aviso tiene tonos válidos', () => {
    [start('work'), start('rest'), start('prepare'), start('timer'), tick, finish].forEach(
      (cue) => {
        const tones = tonesFor(cue);
        expect(tones.length).toBeGreaterThan(0);
        tones.forEach((tone) => {
          expect(tone.frequencyHz).toBeGreaterThan(100);
          expect(tone.durationMs).toBeGreaterThan(0);
          expect(tone.delayMs).toBeGreaterThanOrEqual(0);
        });
      },
    );
  });

  it('distingue sonoramente trabajo y descanso', () => {
    expect(tonesFor(start('work'))).not.toEqual(tonesFor(start('rest')));
    expect(tonesFor(start('work'))).toEqual(tonesFor(start('timer')));
  });

  it('el final suena más largo que un pitido de cuenta atrás', () => {
    expect(tonesFor(finish).length).toBeGreaterThan(tonesFor(tick).length);
  });

  it('cada estilo de sonido tiene inicio, descanso y final propios y válidos', () => {
    const signatures = new Set<string>();
    SOUND_STYLES.forEach((style) => {
      const set = [start('work'), start('rest'), finish].map((cue) => tonesFor(cue, style));
      set.forEach((tones) => {
        expect(tones.length).toBeGreaterThan(0);
        tones.forEach((tone) => {
          expect(tone.frequencyHz).toBeGreaterThan(50);
          expect(tone.durationMs).toBeGreaterThan(0);
          expect(tone.gain ?? 1).toBeLessThanOrEqual(1);
          (tone.glideHz ?? []).forEach((hz) => {
            expect(hz).toBeGreaterThan(50);
          });
        });
      });
      expect(set[0]).not.toEqual(set[1]);
      signatures.add(JSON.stringify(set[0]));
    });
    expect(signatures.size).toBe(SOUND_STYLES.length);
  });

  it('la cuenta atrás y la preparación usan siempre el pitido corto', () => {
    expect(tonesFor(tick, 'boar')).toEqual(tonesFor(tick));
    expect(tonesFor(start('prepare'), 'shipHorn')).toEqual(tonesFor(start('prepare')));
  });

  it('vibra con patrones distintos', () => {
    expect(vibrationFor(tick)).toEqual([40]);
    expect(vibrationFor(start('work'))).not.toEqual(vibrationFor(start('rest')));
    expect(vibrationFor(finish).length).toBeGreaterThan(3);
  });

  it('el texto hablado depende de la fase y no habla en los pitidos', () => {
    expect(spokenTextFor(tick, t)).toBeNull();
    expect(spokenTextFor(finish, t)).toBe('Terminado');
    expect(spokenTextFor(start('work', 3), t)).toBe('Ronda 3');
    expect(spokenTextFor(start('work'), t)).toBe('Ya');
    expect(spokenTextFor(start('rest'), t)).toBe('Descanso');
    expect(spokenTextFor(start('setRest'), t)).toBe('Descanso de serie');
  });
});

describe('DeviceCuePlayer', () => {
  function setup(settings: Partial<Settings> = {}): {
    player: DeviceCuePlayer;
    tones: { unlock: ReturnType<typeof vi.fn>; play: ReturnType<typeof vi.fn> };
    speech: { prime: ReturnType<typeof vi.fn>; speak: ReturnType<typeof vi.fn> };
    vibration: { vibrate: ReturnType<typeof vi.fn> };
  } {
    const tones = { unlock: vi.fn(), play: vi.fn() };
    const speech = { prime: vi.fn(), speak: vi.fn() };
    const vibration = { vibrate: vi.fn() };
    const player = new DeviceCuePlayer({
      tones,
      speech,
      vibration,
      settings: () => ({ ...DEFAULT_SETTINGS, ...settings }),
      translate: t,
      locale: () => 'es',
    });
    return { player, tones, speech, vibration };
  }

  it('por defecto suena y vibra, pero no habla', () => {
    const { player, tones, speech, vibration } = setup();
    player.play(start('work', 1));
    expect(tones.play).toHaveBeenCalledWith(tonesFor(start('work', 1)), 0.8);
    expect(vibration.vibrate).toHaveBeenCalled();
    expect(speech.speak).not.toHaveBeenCalled();
  });

  it('usa el estilo de sonido elegido', () => {
    const { player, tones } = setup({ soundStyle: 'bell', volume: 50 });
    player.play(finish);
    expect(tones.play).toHaveBeenCalledWith(tonesFor(finish, 'bell'), 0.5);
  });

  it('respeta los ajustes: sin sonido ni vibración, con voz', () => {
    const { player, tones, speech, vibration } = setup({
      sound: false,
      vibration: false,
      voice: true,
    });
    player.play(start('work', 2));
    expect(tones.play).not.toHaveBeenCalled();
    expect(vibration.vibrate).not.toHaveBeenCalled();
    expect(speech.speak).toHaveBeenCalledWith('Ronda 2', 'es');
  });

  it('no pronuncia nada en los pitidos de cuenta atrás', () => {
    const { player, speech } = setup({ voice: true });
    player.play(tick);
    expect(speech.speak).not.toHaveBeenCalled();
  });

  it('unlock desbloquea el audio y solo calienta la voz si está activada', () => {
    const off = setup();
    off.player.unlock();
    expect(off.tones.unlock).toHaveBeenCalled();
    expect(off.speech.prime).not.toHaveBeenCalled();
    const on = setup({ voice: true });
    on.player.unlock();
    expect(on.speech.prime).toHaveBeenCalled();
  });
});
