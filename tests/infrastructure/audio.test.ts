import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebAudioSounds } from '../../src/infrastructure/audio';
import type { Sound } from '../../src/infrastructure/cue-presentation';
import { tone } from '../../src/infrastructure/sound-styles';

class FakeParam {
  value = 0;
  readonly calls: [string, number, number][] = [];
  setValueAtTime(value: number, time: number): void {
    this.calls.push(['set', value, time]);
  }
  linearRampToValueAtTime(value: number, time: number): void {
    this.calls.push(['ramp', value, time]);
  }
}

const SAMPLE = { duration: 2 };

interface Source {
  buffer: unknown;
  start: ReturnType<typeof vi.fn>;
}

const created = {
  oscillators: 0,
  gains: [] as FakeParam[],
  sources: [] as Source[],
  resumed: 0,
  decodeShouldFail: false,
};

class FakeAudioContext {
  state = 'suspended';
  currentTime = 1;
  destination = {};
  createOscillator(): unknown {
    created.oscillators += 1;
    return {
      type: '',
      frequency: new FakeParam(),
      connect: (next: unknown) => next,
      start: vi.fn(),
      stop: vi.fn(),
    };
  }
  createGain(): unknown {
    const gain = new FakeParam();
    created.gains.push(gain);
    return { gain, connect: (next: unknown) => next };
  }
  createBufferSource(): unknown {
    const source: Source = { buffer: null, start: vi.fn() };
    created.sources.push(source);
    return {
      ...source,
      connect: (next: unknown) => next,
      get start() {
        return source.start;
      },
      set buffer(value: unknown) {
        source.buffer = value;
      },
    };
  }
  decodeAudioData(): Promise<unknown> {
    return created.decodeShouldFail
      ? Promise.reject(new Error('formato'))
      : Promise.resolve(SAMPLE);
  }
  resume(): Promise<void> {
    created.resumed += 1;
    this.state = 'running';
    return Promise.resolve();
  }
}

const ok = (): Response => new Response(new ArrayBuffer(8), { status: 200 });
const missing = (): Response => new Response('no existe', { status: 404 });
const output = (fetchFn: () => Promise<Response>): WebAudioSounds =>
  new WebAudioSounds({ baseUrl: '/app/', fetchFn: fetchFn });

const recorded = (maxSeconds: number | null, repeats: number): Sound => ({
  sample: { name: 'horn', plan: { maxSeconds, repeats } },
  tones: [tone(660, 300)],
});

afterEach(() => {
  vi.unstubAllGlobals();
  created.oscillators = 0;
  created.gains = [];
  created.sources = [];
  created.resumed = 0;
  created.decodeShouldFail = false;
});

describe('WebAudioSounds', () => {
  it('unlock reanuda el contexto y precarga las grabaciones pedidas una sola vez', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const fetchFn = vi.fn(() => Promise.resolve(ok()));
    const sounds = output(fetchFn);
    sounds.unlock(['horn']);
    sounds.unlock(['horn']);
    expect(created.resumed).toBe(1);
    await vi.waitFor(() => {
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });
    expect(fetchFn).toHaveBeenCalledWith('/app/sounds/horn.mp3');
  });

  it('reproduce la grabación entera con el volumen elegido', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    output(() => Promise.resolve(ok())).play(recorded(null, 1), 0.5);
    await vi.waitFor(() => {
      expect(created.sources).toHaveLength(1);
    });
    expect(created.sources[0]?.buffer).toBe(SAMPLE);
    expect(created.sources[0]?.start).toHaveBeenCalledWith(1, 0, 2);
    expect(created.gains[0]?.calls).toEqual([['set', 0.5, 1]]);
    expect(created.oscillators).toBe(0);
  });

  it('recorta la grabación con un fundido para evitar chasquidos', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    output(() => Promise.resolve(ok())).play(recorded(0.7, 1), 1);
    await vi.waitFor(() => {
      expect(created.sources).toHaveLength(1);
    });
    expect(created.sources[0]?.start).toHaveBeenCalledWith(1, 0, 0.7);
    const calls = created.gains[0]?.calls ?? [];
    expect(calls.at(-1)).toEqual(['ramp', 0, 1.7]);
  });

  it('repite la grabación con una pausa entre repeticiones', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    output(() => Promise.resolve(ok())).play(recorded(null, 2), 1);
    await vi.waitFor(() => {
      expect(created.sources).toHaveLength(2);
    });
    expect(created.sources[1]?.start.mock.calls[0]?.[0]).toBeCloseTo(1 + 2 + 0.15);
  });

  it('una vez cargada no vuelve a pedirla', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const fetchFn = vi.fn(() => Promise.resolve(ok()));
    const sounds = output(fetchFn);
    sounds.play(recorded(null, 1), 1);
    await vi.waitFor(() => {
      expect(created.sources).toHaveLength(1);
    });
    sounds.play(recorded(null, 1), 1);
    expect(created.sources).toHaveLength(2);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('si falta la grabación o no se decodifica, suena el pitido de respaldo', async () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    output(() => Promise.resolve(missing())).play(recorded(null, 1), 0.5);
    await vi.waitFor(() => {
      expect(created.oscillators).toBe(1);
    });
    expect(created.sources).toHaveLength(0);
    const [, up, down] = created.gains[0]?.calls ?? [];
    expect(up?.[1]).toBeCloseTo(0.3);
    expect(down?.[1]).toBe(0);

    created.decodeShouldFail = true;
    output(() => Promise.resolve(ok())).play(recorded(null, 1), 1);
    output(() => Promise.reject(new Error('sin red'))).play(recorded(null, 1), 1);
    await vi.waitFor(() => {
      expect(created.oscillators).toBe(3);
    });
  });

  it('los avisos sin grabación (cuenta atrás) suenan como pitidos sin tocar la red', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    const fetchFn = vi.fn(() => Promise.resolve(ok()));
    output(fetchFn).play({ sample: null, tones: [tone(880, 100), tone(990, 100, 150)] }, 1);
    expect(created.oscillators).toBe(2);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('con volumen 0 no reproduce nada', () => {
    vi.stubGlobal('AudioContext', FakeAudioContext);
    output(() => Promise.resolve(ok())).play(recorded(null, 1), 0);
    expect(created.oscillators + created.sources.length).toBe(0);
  });

  it('sin Web Audio no falla', () => {
    vi.stubGlobal('AudioContext', undefined);
    const sounds = output(() => Promise.resolve(ok()));
    expect(() => {
      sounds.unlock(['horn']);
      sounds.play(recorded(null, 1), 1);
    }).not.toThrow();
  });
});
