import type { WakeLockStatus } from '../../application/ports';
import type { SessionSnapshot, TimerSession } from '../../application/session';
import { compilePlan } from '../../domain/plan';
import { formatClock } from '../../domain/time';
import type { Plan, TimerDraft } from '../../domain/types';
import type { MessageKey, Translate } from '../../i18n';
import type { AppContext, View } from '../context';
import { h, replaceChildren, setText } from '../dom';
import { routeHash } from '../routes';
import { clockSize, lapEntries, mainBlockStart, metaText, phaseProgress } from './runner-model';

const EXIT_CONFIRM_MS = 3000;
const VISIBLE_LAPS = 5;

class RunnerView {
  readonly element: HTMLElement;
  private readonly t: Translate;
  private readonly plan: Plan;
  private readonly session: TimerSession;
  private readonly kind: TimerDraft['config']['kind'];
  private readonly phaseLabel = h('p', {
    class: 'runner__phase',
    attrs: { 'aria-live': 'polite' },
  });
  private readonly clock = h('p', {
    class: 'runner__clock',
    attrs: { role: 'timer', 'aria-live': 'off' },
  });
  private readonly meta = h('p', { class: 'runner__meta' });
  private readonly sub = h('p', { class: 'runner__sub' });
  private readonly progress = h('div', { class: 'progress__bar' });
  private readonly marks = h('div', { class: 'runner__marks' });
  private readonly controls = h('div', { class: 'runner__controls' });
  private readonly screenNote = h('p', { class: 'runner__screen' });
  private readonly screenWarning = h('p', {
    class: 'runner__warning',
    attrs: { role: 'alert', hidden: true },
  });
  private controlsKey = '';
  private readonly cleanups: (() => void)[] = [];

  constructor(
    private readonly ctx: AppContext,
    draft: TimerDraft,
  ) {
    this.t = ctx.i18n.t;
    this.kind = draft.config.kind;
    this.plan = compilePlan(draft.config);
    this.session = ctx.createSession(this.plan);
    this.element = this.buildLayout(draft.name);
    this.cleanups.push(
      this.session.subscribe((snapshot) => {
        this.render(snapshot);
      }),
    );
    this.cleanups.push(
      ctx.screenAwake.onChange((status) => {
        this.renderScreen(status);
      }),
    );
    this.listenForVisibility();
    this.render(this.session.snapshot);
  }

  dispose(): void {
    this.cleanups.forEach((cleanup) => {
      cleanup();
    });
    this.session.dispose();
    void this.ctx.screenAwake.stop();
  }

  private listenForVisibility(): void {
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') {
        this.session.tick();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    this.cleanups.push(() => {
      document.removeEventListener('visibilitychange', onVisible);
    });
  }

  private buildLayout(name: string): HTMLElement {
    return h(
      'section',
      { class: 'runner' },
      h('p', { class: 'runner__name' }, name),
      this.screenNote,
      this.screenWarning,
      this.phaseLabel,
      this.clock,
      this.meta,
      h('div', { class: 'progress', attrs: { 'aria-hidden': true } }, this.progress),
      this.sub,
      this.marks,
      this.controls,
    );
  }

  private render(snapshot: SessionSnapshot): void {
    const { state, status } = snapshot;
    this.element.dataset['phase'] = status === 'ready' ? 'ready' : state.phase.kind;
    this.element.dataset['status'] = status;
    setText(this.phaseLabel, this.phaseText(snapshot));
    this.renderClock(snapshot);
    setText(this.meta, metaText(state.phase, this.t));
    this.progress.style.setProperty(
      '--progress',
      phaseProgress(state.phase, state.phaseElapsedMs).toFixed(4),
    );
    setText(this.sub, this.subText(snapshot));
    this.renderMarks(snapshot);
    this.renderControls(snapshot);
    if (status === 'finished') {
      void this.ctx.screenAwake.stop();
    }
  }

  private phaseText({ status, state }: SessionSnapshot): string {
    if (status === 'ready') {
      return this.t('run.ready');
    }
    return status === 'finished'
      ? this.t('run.done')
      : this.t(`phase.${state.phase.kind}` satisfies MessageKey);
  }

  private renderClock({ status, state }: SessionSnapshot): void {
    let text: string;
    if (status === 'finished') {
      const origin = this.kind === 'fortime' ? mainBlockStart(this.plan) : 0;
      text = formatClock(state.totalElapsedMs - origin);
    } else {
      text = formatClock(state.displayMs, state.phase.direction === 'down' ? 'ceil' : 'floor');
    }
    setText(this.clock, text);
    this.clock.dataset['chars'] = clockSize(text);
  }

  private subText({ status, state }: SessionSnapshot): string {
    if (status === 'finished') {
      return this.t('run.finalTime');
    }
    const multiPhase = this.plan.phases.length > 1;
    if (!multiPhase || state.totalRemainingMs === null) {
      return '';
    }
    return this.t('run.remaining', { time: formatClock(state.totalRemainingMs, 'ceil') });
  }

  private renderMarks({ marks, status }: SessionSnapshot): void {
    if (this.kind === 'amrap') {
      replaceChildren(
        this.marks,
        h('p', { class: 'runner__rounds' }, this.t('run.rounds', { count: marks.length })),
      );
    } else if (this.kind === 'fortime') {
      const entries = lapEntries(
        marks,
        mainBlockStart(this.plan),
        status === 'finished' ? Infinity : VISIBLE_LAPS,
      );
      replaceChildren(
        this.marks,
        ...entries.map((entry) =>
          h(
            'p',
            { class: 'runner__lap' },
            this.t('run.lap', { n: entry.n, time: formatClock(entry.ms) }),
          ),
        ),
      );
    }
  }

  private renderControls({ status, state }: SessionSnapshot): void {
    const key = `${status}:${state.phase.kind === 'prepare' ? 'p' : 'm'}`;
    if (key === this.controlsKey) {
      return;
    }
    this.controlsKey = key;
    const builders = {
      ready: () => this.readyControls(),
      running: () => this.activeControls(state.phase.kind === 'prepare'),
      paused: () => this.activeControls(state.phase.kind === 'prepare'),
      finished: () => this.finishedControls(),
    } as const;
    replaceChildren(this.controls, ...builders[status]());
  }

  private button(label: string, className: string, onClick: () => void): HTMLButtonElement {
    return h(
      'button',
      { class: `button ${className}`, attrs: { type: 'button' }, on: { click: onClick } },
      label,
    );
  }

  private readyControls(): HTMLElement[] {
    return [
      this.button(this.t('run.begin'), 'button--primary button--huge', () => {
        this.begin();
      }),
      this.exitButton(false),
    ];
  }

  private begin(): void {
    this.ctx.unlockFeedback();
    void this.ctx.screenAwake.start();
    this.session.start();
  }

  private activeControls(inPrepare: boolean): HTMLElement[] {
    const paused = this.session.snapshot.status === 'paused';
    const transport = h(
      'div',
      { class: 'runner__row' },
      this.plan.phases.length > 1
        ? this.button('◀◀', 'button--round', () => {
            this.session.skipPrevious();
          })
        : null,
      this.button(
        this.t(paused ? 'run.resume' : 'run.pause'),
        'button--primary button--huge',
        () => {
          this.session.toggle();
        },
      ),
      this.plan.phases.length > 1
        ? this.button('▶▶', 'button--round', () => {
            this.session.skipNext();
          })
        : null,
    );
    const mark = this.markButton(inPrepare);
    const end = h(
      'div',
      { class: 'runner__row' },
      this.button(this.t('run.finish'), '', () => {
        this.session.finish();
      }),
      this.exitButton(true),
    );
    return [transport, mark, end].filter((item): item is HTMLElement => item !== null);
  }

  private markButton(disabled: boolean): HTMLElement | null {
    const labels = { amrap: 'run.markRound', fortime: 'run.markLap' } as const;
    if (this.kind !== 'amrap' && this.kind !== 'fortime') {
      return null;
    }
    const button = this.button(this.t(labels[this.kind]), 'button--accent button--huge', () => {
      this.session.addMark();
    });
    button.disabled = disabled;
    return button;
  }

  private finishedControls(): HTMLElement[] {
    return [
      this.button(this.t('run.again'), 'button--primary button--huge', () => {
        this.session.reset();
      }),
      this.exitButton(false),
    ];
  }

  /** Con el entrenamiento en marcha, salir exige un segundo toque para evitar pérdidas por error. */
  private exitButton(needsConfirmation: boolean): HTMLButtonElement {
    let armed: ReturnType<typeof setTimeout> | undefined;
    const button = this.button(this.t('run.close'), 'button--ghost', () => {
      if (!needsConfirmation || armed !== undefined) {
        this.ctx.navigate(routeHash.home);
        return;
      }
      setText(button, this.t('run.confirmClose'));
      armed = setTimeout(() => {
        armed = undefined;
        setText(button, this.t('run.close'));
      }, EXIT_CONFIRM_MS);
    });
    return button;
  }

  private renderScreen(status: WakeLockStatus): void {
    const warnings: Partial<Record<WakeLockStatus, MessageKey>> = {
      unsupported: 'run.screenUnsupported',
      denied: 'run.screenDenied',
    };
    const warning = warnings[status];
    this.screenWarning.hidden = warning === undefined;
    setText(this.screenWarning, warning === undefined ? '' : this.t(warning));
    setText(this.screenNote, status === 'active' ? `● ${this.t('run.screenOn')}` : '');
  }
}

export function createRunnerView(ctx: AppContext): View | null {
  const draft = ctx.pendingRun;
  if (draft === null) {
    return null;
  }
  const view = new RunnerView(ctx, draft);
  return {
    element: view.element,
    dispose: () => {
      view.dispose();
    },
  };
}
