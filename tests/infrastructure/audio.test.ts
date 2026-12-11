import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebAudioBeeper } from '../../src/infrastructure/audio';

class FakeParam {
  value = 0;
  readonly calls: [string, number, number?][] = [];
  setValueAtTime(value: number, time: number): void {
    this.calls.push(['set', value, time]);
  }
  linearRampToValueAtTime(value: number, time: number): void {
    this.calls.push(['ramp', value, time]);
  }
}

const created: { oscillators: number; gains: FakeParam[]; resumed: number } = {
  oscillators: 0,
  gains: [],
  resumed: 0,
};

class FakeAudioContext {
  state = 'suspended';
  currentTime = 1;
  destination = {};
  createOscillator(): unknown {
    created.oscillators += 1;
    const node = {
      type: '',
      frequency: new FakeParam(),
      connect: (next: unknown) => next,
      start: vi.fn(),
      stop: vi.fn(),
    };
    return node;
  }
  createGain(): unknown {
    const gain = new FakeParam();
    created.gains.push(gain);
    return { gain, connect: (next: unknown) => next };
  }
  resume(): Promise<void> {
    created.resumed += 1;
    this.state = 'running';
    return Promise.resolve();
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  created.oscillators = 0;
  created.gains = [];
  created.resumed = 0;
});

describe('WebAudioBeeper', () => {
  it('unlock crea y reanuda el contexto', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    new WebAudioBeeper().unlock();
    expect(created.resumed).toBe(1);
  });

  it('reproduce un oscilador por tono con envolvente sin clics', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const beeper = new WebAudioBeeper();
    beeper.play(
      [
        { frequencyHz: 880, durationMs: 100, delayMs: 0 },
        { frequencyHz: 660, durationMs: 100, delayMs: 200 },
      ],
      0.5,
    );
    expect(created.oscillators).toBe(2);
    const [, up, down] = created.gains[0]!.calls;
    expect(up![1]).toBeCloseTo(0.3);
    expect(down![1]).toBe(0);
  });

  it('con volumen 0 no reproduce nada', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    new WebAudioBeeper().play([{ frequencyHz: 880, durationMs: 100, delayMs: 0 }], 0);
    expect(created.oscillators).toBe(0);
  });

  it('sin Web Audio no falla', () => {
    vi.stubGlobal('AudioContext', undefined);
    const beeper = new WebAudioBeeper();
    expect(() => {
      beeper.unlock();
      beeper.play([{ frequencyHz: 880, durationMs: 100, delayMs: 0 }], 1);
    }).not.toThrow();
  });
});
