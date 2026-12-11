import type { TimerLibrary } from '../application/library';
import type { ScreenAwake } from '../application/ports';
import type { TimerSession } from '../application/session';
import type { SettingsStore } from '../application/settings';
import type { Plan, TimerDraft } from '../domain/types';
import type { I18n } from '../i18n';
import type { ShareOutcome } from '../infrastructure/share-link';

export interface UpdateChannel {
  available(): boolean;
  apply(): void;
  onChange(listener: () => void): () => void;
}

/** Dependencias que las vistas reciben ya construidas (inyección en la raíz de composición). */
export interface AppContext {
  readonly i18n: I18n;
  readonly library: TimerLibrary;
  readonly settings: SettingsStore;
  readonly screenAwake: ScreenAwake;
  readonly updates: UpdateChannel;
  readonly version: string;
  /** Entrenamiento pendiente de ejecutar; lo deja el editor y lo consume el ejecutor. */
  pendingRun: TimerDraft | null;
  navigate(hash: string): void;
  createSession(plan: Plan): TimerSession;
  /** Debe llamarse dentro de un gesto del usuario. */
  unlockFeedback(): void;
  previewSound(): void;
  share(draft: TimerDraft): Promise<ShareOutcome>;
}

export interface View {
  readonly element: HTMLElement;
  dispose?(): void;
}
