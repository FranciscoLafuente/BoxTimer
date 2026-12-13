import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, SOUND_STYLES } from '../../src/application/settings';
import type { Settings } from '../../src/application/settings';
import type { Cue } from '../../src/domain/cues';
import type { Phase, PhaseKind } from '../../src/domain/types';
import { I18n } from '../../src/i18n';
import { soundFor, spokenTextFor, vibrationFor } from '../../src/infrastructure/cue-presentation';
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
  it('cada aviso tiene pitidos válidos (sonido propio o respaldo)', () => {
    [start('work'), start('rest'), start('prepare'), start('timer'), tick, finish].forEach(
      (cue) => {
        const { tones } = soundFor(cue, 'horn');
        expect(tones.length).toBeGreaterThan(0);
        tones.forEach((tone) => {
          expect(tone.frequencyHz).toBeGreaterThan(100);
          expect(tone.durationMs).toBeGreaterThan(0);
          expect(tone.delayMs).toBeGreaterThanOrEqual(0);
        });
      },
    );
  });

  it('trabajo, descanso y final usan la grabación del estilo con planes distintos', () => {
    SOUND_STYLES.forEach((style) => {
      const [work, rest, end] = [start('work'), start('rest'), finish].map((cue) =>
        soundFor(cue, style),
      );
      [work, rest, end].forEach((sound) => {
        expect(sound?.sample?.name).toBe(style);
      });
      expect(work?.sample?.plan).not.toEqual(rest?.sample?.plan);
      expect(end?.sample?.plan.repeats).toBeGreaterThan(1);
      expect(soundFor(start('timer'), style)).toEqual(work);
    });
  });

  it('la cuenta atrás y la preparación usan siempre pitidos, sea cual sea el estilo', () => {
    [tick, start('prepare')].forEach((cue) => {
      const sound = soundFor(cue, 'pig');
      expect(sound.sample).toBeNull();
      expect(sound).toEqual(soundFor(cue, 'scream'));
    });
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
    sounds: { unlock: ReturnType<typeof vi.fn>; play: ReturnType<typeof vi.fn> };
    speech: { prime: ReturnType<typeof vi.fn>; speak: ReturnType<typeof vi.fn> };
    vibration: { vibrate: ReturnType<typeof vi.fn> };
  } {
    const sounds = { unlock: vi.fn(), play: vi.fn() };
    const speech = { prime: vi.fn(), speak: vi.fn() };
    const vibration = { vibrate: vi.fn() };
    const player = new DeviceCuePlayer({
      sounds,
      speech,
      vibration,
      settings: () => ({ ...DEFAULT_SETTINGS, ...settings }),
      translate: t,
      locale: () => 'es',
    });
    return { player, sounds, speech, vibration };
  }

  it('por defecto suena y vibra, pero no habla', () => {
    const { player, sounds, speech, vibration } = setup();
    player.play(start('work', 1));
    expect(sounds.play).toHaveBeenCalledWith(soundFor(start('work', 1), 'horn'), 0.8);
    expect(vibration.vibrate).toHaveBeenCalled();
    expect(speech.speak).not.toHaveBeenCalled();
  });

  it('usa el estilo de sonido elegido', () => {
    const { player, sounds } = setup({ soundStyle: 'boxingBell', volume: 50 });
    player.play(finish);
    expect(sounds.play).toHaveBeenCalledWith(soundFor(finish, 'boxingBell'), 0.5);
  });

  it('respeta los ajustes: sin sonido ni vibración, con voz', () => {
    const { player, sounds, speech, vibration } = setup({
      sound: false,
      vibration: false,
      voice: true,
    });
    player.play(start('work', 2));
    expect(sounds.play).not.toHaveBeenCalled();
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
    expect(off.sounds.unlock).toHaveBeenCalledWith(['horn']);
    expect(off.speech.prime).not.toHaveBeenCalled();
    const on = setup({ voice: true });
    on.player.unlock();
    expect(on.speech.prime).toHaveBeenCalled();
  });
});
