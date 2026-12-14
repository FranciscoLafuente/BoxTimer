import type { WakeLockStatus } from '../../application/ports';
import type { SessionSnapshot, TimerSession } from '../../application/session';
import { compilePlan } from '../../domain/plan';
import { formatClock } from '../../domain/time';
import type { Plan, TimerDraft } from '../../domain/types';
import type { MessageKey, Translate } from '../../i18n';
import type { AppContext, View } from '../context';
import { h, replaceChildren, setText } from '../dom';
import { backButton, iconButton } from '../components/icon-button';
import { routeHash } from '../routes';
import { CounterBox } from './counter-box';
import { clockSize, counters, lapEntries, mainBlockStart, phaseProgress } from './runner-model';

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
  private readonly sub = h('p', { class: 'runner__sub' });
  private readonly hasCounters: boolean;
  private readonly setsBox: CounterBox;
  private readonly roundsBox: CounterBox;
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
    this.hasCounters = this.plan.phases.some((phase) => phase.round > 0);
    this.setsBox = new CounterBox('runner__counter--sets', this.t('run.setsLeft'));
    this.roundsBox = new CounterBox('runner__counter--rounds', this.t('run.roundsLeft'));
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
    this.renderScreen(ctx.screenAwake.status);
  }

  dispose(): void {
    this.cleanups.forEach((cleanup) => {
      cleanup();
    });
    this.session.dispose();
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
    const footer = this.buildFooter();
    return h(
      'section',
      { class: 'runner' },
      this.screenWarning,
      h(
        'div',
        { class: 'runner__display' },
        this.phaseLabel,
        this.clock,
        h('div', { class: 'progress', attrs: { 'aria-hidden': true } }, this.progress),
        this.sub,
        this.controls,
      ),
      footer,
    );
  }

  private buildFooter(): HTMLElement | null {
    if (this.markButton !== null) {
      return h('div', { class: 'runner__footer' }, this.marks, this.markButton);
    }
    return this.hasCounters
      ? h(
          'div',
          { class: 'runner__footer runner__footer--counters' },
          this.setsBox.element,
          this.roundsBox.element,
        )
      : null;
  }

  private render(snapshot: SessionSnapshot): void {
    const { state, status } = snapshot;
    this.element.dataset['phase'] = status === 'ready' ? 'ready' : state.phase.kind;
    this.element.dataset['status'] = status;
    setText(this.phaseLabel, this.phaseText(snapshot));
    this.renderClock(snapshot);
    this.progress.style.setProperty(
      '--progress',
      phaseProgress(state.phase, state.phaseElapsedMs).toFixed(4),
    );
    setText(this.sub, this.subText(snapshot));
    this.renderMarks(snapshot);
    this.renderCounters(snapshot);
    this.renderControls(snapshot);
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

  /** For Time y cronómetro registran vueltas. */
  private usesLaps(): boolean {
    return this.kind === 'fortime' || this.kind === 'stopwatch';
  }

  /** Series restantes (abajo a la izquierda) y rondas restantes (abajo a la derecha). */
  private renderCounters({ state, status }: SessionSnapshot): void {
    if (!this.hasCounters) {
      return;
    }
    const left = counters(this.plan, state, status === 'finished');
    this.setsBox.update(left.sets);
    this.roundsBox.update(left.rounds);
  }

  private renderMarks({ marks, status }: SessionSnapshot): void {
    if (this.usesLaps()) {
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

  /** Izquierda: salir; derecha: empezar (mismas posiciones que stop y play). */
  private readyControls(): HTMLElement[] {
    return [
      this.exitButton(),
      iconButton('play', this.t('run.begin'), 'runner__right button--primary', () => {
        this.begin();
      }),
    ];
  }

  private begin(): void {
    this.ctx.unlockFeedback();
    // El bloqueo ya se pidió al abrir la app; aquí se reintenta (dentro del gesto) y se avisa si falla.
    void this.ctx.screenAwake.start().then(() => {
      this.renderScreen(this.ctx.screenAwake.status);
    });
    this.session.start();
  }

  /** Izquierda: terminar (stop); derecha: pausa o continuar (play). */
  private activeControls(paused: boolean): HTMLElement[] {
    return [
      iconButton('stop', this.t('run.finish'), 'runner__left button--stop', () => {
        this.session.finish();
      }),
      iconButton(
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
    if (!this.usesLaps()) {
      return null;
    }
    const label = this.t('run.markLap');
    const button = iconButton('plus', label, 'button--accent runner__mark', () => {
      this.session.addMark();
    });
    button.hidden = true;
    return button;
  }

  private finishedControls(): HTMLElement[] {
    return [
      this.exitButton(),
      this.button(this.t('run.again'), 'runner__right button--primary', () => {
        this.session.reset();
      }),
    ];
  }

  /** El mismo botón de volver que en el resto de pantallas, a mayor tamaño. */
  private exitButton(): HTMLButtonElement {
    return backButton(
      this.t('run.close'),
      () => {
        this.ctx.navigate(routeHash.home);
      },
      'runner__left button--stop',
    );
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
