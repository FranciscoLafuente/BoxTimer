import type { WakeLockStatus } from '../../application/ports';
import type { SessionSnapshot, TimerSession } from '../../application/session';
import { compilePlan } from '../../domain/plan';
import { formatClock } from '../../domain/time';
import type { Plan, TimerDraft } from '../../domain/types';
import type { MessageKey, Translate } from '../../i18n';
import type { AppContext, View } from '../context';
import { h, replaceChildren, setText } from '../dom';
import { icon } from '../icons';
import type { IconName } from '../icons';
import { routeHash } from '../routes';
import { clockSize, lapEntries, mainBlockStart, metaText, phaseProgress } from './runner-model';

const VISIBLE_LAPS = 3;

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
  private readonly markButton: HTMLButtonElement | null;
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
    this.markButton = this.buildMarkButton();
    this.element = this.buildLayout();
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

  /**
   * El pie (vueltas/rondas y botón «+») tiene altura fija: añadir vueltas nunca
   * desplaza el reloj. Los tipos sin marcas no tienen pie.
   */
  private buildLayout(): HTMLElement {
    const footer =
      this.markButton === null
        ? null
        : h('div', { class: 'runner__footer' }, this.marks, this.markButton);
    return h(
      'section',
      { class: 'runner' },
      this.screenWarning,
      h(
        'div',
        { class: 'runner__display' },
        this.phaseLabel,
        this.clock,
        this.meta,
        h('div', { class: 'progress', attrs: { 'aria-hidden': true } }, this.progress),
        this.sub,
        this.controls,
      ),
      footer,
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
      const origin = this.usesLaps() ? mainBlockStart(this.plan) : 0;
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

  /** For Time y cronómetro registran vueltas; AMRAP cuenta rondas. */
  private usesLaps(): boolean {
    return this.kind === 'fortime' || this.kind === 'stopwatch';
  }

  private renderMarks({ marks, status }: SessionSnapshot): void {
    if (this.kind === 'amrap') {
      replaceChildren(
        this.marks,
        h('p', { class: 'runner__rounds' }, this.t('run.rounds', { count: marks.length })),
      );
    } else if (this.usesLaps()) {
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
    // «+» solo con el tiempo corriendo (ni en pausa ni durante la preparación).
    if (this.markButton !== null) {
      this.markButton.hidden = status !== 'running' || state.phase.kind === 'prepare';
    }
    if (status === this.controlsKey) {
      return;
    }
    this.controlsKey = status;
    const builders = {
      ready: () => this.readyControls(),
      running: () => this.activeControls(false),
      paused: () => this.activeControls(true),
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

  /** Botón redondo con icono; el texto queda como nombre accesible. */
  private iconButton(
    name: IconName,
    label: string,
    className: string,
    onClick: () => void,
  ): HTMLButtonElement {
    const button = h('button', {
      class: `button button--control ${className}`,
      attrs: { type: 'button', 'aria-label': label, title: label },
      on: { click: onClick },
    });
    button.appendChild(icon(name));
    return button;
  }

  /** Izquierda: salir; derecha: empezar (mismas posiciones que stop y play). */
  private readyControls(): HTMLElement[] {
    return [
      this.iconButton('back', this.t('run.close'), 'runner__left button--stop', () => {
        this.ctx.navigate(routeHash.home);
      }),
      this.iconButton('play', this.t('run.begin'), 'runner__right button--primary', () => {
        this.begin();
      }),
    ];
  }

  private begin(): void {
    this.ctx.unlockFeedback();
    void this.ctx.screenAwake.start();
    this.session.start();
  }

  /** Izquierda: terminar (stop); derecha: pausa o continuar (play). */
  private activeControls(paused: boolean): HTMLElement[] {
    return [
      this.iconButton('stop', this.t('run.finish'), 'runner__left button--stop', () => {
        this.session.finish();
      }),
      this.iconButton(
        paused ? 'play' : 'pause',
        this.t(paused ? 'run.resume' : 'run.pause'),
        'runner__right button--primary',
        () => {
          this.session.toggle();
        },
      ),
    ];
  }

  private buildMarkButton(): HTMLButtonElement | null {
    if (this.kind !== 'amrap' && !this.usesLaps()) {
      return null;
    }
    const label = this.t(this.kind === 'amrap' ? 'run.markRound' : 'run.markLap');
    const button = this.iconButton('plus', label, 'button--accent runner__mark', () => {
      this.session.addMark();
    });
    button.hidden = true;
    return button;
  }

  private finishedControls(): HTMLElement[] {
    return [
      this.button(this.t('run.close'), 'runner__left button--ghost', () => {
        this.ctx.navigate(routeHash.home);
      }),
      this.button(this.t('run.again'), 'runner__right button--primary', () => {
        this.session.reset();
      }),
    ];
  }

  private renderScreen(status: WakeLockStatus): void {
    const warnings: Partial<Record<WakeLockStatus, MessageKey>> = {
      unsupported: 'run.screenUnsupported',
      denied: 'run.screenDenied',
    };
    const warning = warnings[status];
    this.screenWarning.hidden = warning === undefined;
    setText(this.screenWarning, warning === undefined ? '' : this.t(warning));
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
