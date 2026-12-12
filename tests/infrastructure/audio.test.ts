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
  exponentialRampToValueAtTime(value: number, time: number): void {
    this.calls.push(['exp', value, time]);
  }
}

interface FakeOscillator {
  type: string;
  frequency: FakeParam;
  connections: unknown[];
}

const created: {
  oscillators: number;
  nodes: FakeOscillator[];
  gains: FakeParam[];
  filters: { type: string; frequency: FakeParam }[];
  resumed: number;
} = {
  oscillators: 0,
  nodes: [],
  gains: [],
  filters: [],
  resumed: 0,
};

class FakeAudioContext {
  state = 'suspended';
  currentTime = 1;
  destination = {};
  createOscillator(): unknown {
    created.oscillators += 1;
    const connections: unknown[] = [];
    const node = {
      type: '',
      frequency: new FakeParam(),
      connections,
      connect: (next: unknown) => {
        connections.push(next);
        return next;
      },
      start: vi.fn(),
      stop: vi.fn(),
    };
    created.nodes.push(node);
    return node;
  }
  createBiquadFilter(): unknown {
    const filter = { type: '', frequency: new FakeParam(), connect: (next: unknown) => next };
    created.filters.push(filter);
    return filter;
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
  created.nodes = [];
  created.gains = [];
  created.filters = [];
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
    const calls = created.gains[0]!.calls;
    expect(calls[0]).toEqual(['set', 0, 1]);
    expect(calls[1]![1]).toBeCloseTo(0.3);
    expect(calls.at(-1)?.slice(0, 2)).toEqual(['ramp', 0]);
  });

  it('campana: golpe con caída exponencial y onda indicada', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    new WebAudioBeeper().play(
      [{ frequencyHz: 950, durationMs: 1000, delayMs: 0, envelope: 'strike', gain: 0.5 }],
      1,
    );
    const calls = created.gains[0]!.calls;
    expect(calls[1]![1]).toBeCloseTo(0.3);
    expect(calls.at(-1)?.[0]).toBe('exp');
    expect(created.nodes[0]!.type).toBe('sine');
  });

  it('glissando, vibrato y filtro paso bajo para los sonidos complejos', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    new WebAudioBeeper().play(
      [
        {
          frequencyHz: 700,
          durationMs: 400,
          delayMs: 0,
          wave: 'sawtooth',
          glideHz: [700, 1500, 900],
          vibratoHz: 30,
          vibratoDepthHz: 80,
          lowpassHz: 3000,
        },
      ],
      1,
    );
    const [voice, lfo] = created.nodes;
    expect(voice!.type).toBe('sawtooth');
    expect(voice!.frequency.calls).toEqual([
      ['set', 700, 1],
      ['ramp', 1500, 1.2],
      ['ramp', 900, 1.4],
    ]);
    expect(lfo!.frequency.value).toBe(30);
    expect(created.filters).toHaveLength(1);
    expect(created.filters[0]!.frequency.value).toBe(3000);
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
