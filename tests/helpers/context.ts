import { TimerLibrary } from '../../src/application/library';
import type {
  ScreenAwake,
  SettingsRepository,
  TimerRepository,
  WakeLockStatus,
} from '../../src/application/ports';
import { TimerSession } from '../../src/application/session';
import { DEFAULT_SETTINGS, SettingsStore } from '../../src/application/settings';
import type { Settings } from '../../src/application/settings';
import type { SavedTimer } from '../../src/domain/types';
import { I18n } from '../../src/i18n';
import type { AppContext } from '../../src/ui/context';
import { CueRecorder, FakeClock, FakeScheduler } from './fakes';

export class MemoryTimerRepository implements TimerRepository {
  timers: readonly SavedTimer[] = [];

  list(): Promise<readonly SavedTimer[]> {
    return Promise.resolve(this.timers);
  }

  save(timers: readonly SavedTimer[]): Promise<void> {
    this.timers = timers;
    return Promise.resolve();
  }
}

class MemorySettingsRepository implements SettingsRepository {
  load(): Promise<Settings> {
    return Promise.resolve(DEFAULT_SETTINGS);
  }

  save(): Promise<void> {
    return Promise.resolve();
  }
}

export class FakeScreenAwake implements ScreenAwake {
  status: WakeLockStatus = 'inactive';
  starts = 0;
  stops = 0;
  private readonly listeners = new Set<(status: WakeLockStatus) => void>();

  start(): Promise<void> {
    this.starts += 1;
    this.emit('active');
    return Promise.resolve();
  }

  stop(): Promise<void> {
    this.stops += 1;
    this.emit('inactive');
    return Promise.resolve();
  }

  onChange(listener: (status: WakeLockStatus) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(status: WakeLockStatus): void {
    this.status = status;
    this.listeners.forEach((listener) => {
      listener(status);
    });
  }
}

export interface TestContext {
  readonly ctx: AppContext;
  readonly repository: MemoryTimerRepository;
  readonly clock: FakeClock;
  readonly scheduler: FakeScheduler;
  readonly cues: CueRecorder;
  readonly screenAwake: FakeScreenAwake;
  readonly navigations: string[];
}

export function createTestContext(): TestContext {
  const repository = new MemoryTimerRepository();
  const clock = new FakeClock();
  const scheduler = new FakeScheduler();
  const cues = new CueRecorder();
  const screenAwake = new FakeScreenAwake();
  const navigations: string[] = [];
  let counter = 0;
  const ctx: AppContext = {
    i18n: new I18n('es'),
    library: new TimerLibrary(repository, clock, () => `id-${String(++counter)}`),
    settings: new SettingsStore(new MemorySettingsRepository()),
    screenAwake,
    updates: { available: () => false, apply: () => undefined, onChange: () => () => undefined },
    version: '0.0.0-test',
    pendingRun: null,
    navigate: (hash) => {
      navigations.push(hash);
    },
    createSession: (plan) => new TimerSession(plan, { clock, scheduler, cues }),
    unlockFeedback: () => undefined,
    previewSound: () => undefined,
    share: () => Promise.resolve('copied'),
  };
  return { ctx, repository, clock, scheduler, cues, screenAwake, navigations };
}
