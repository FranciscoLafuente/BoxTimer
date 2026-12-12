import { InvalidTimerError, LibraryFullError } from '../../application/library';
import { compilePlan } from '../../domain/plan';
import { defaultConfig } from '../../domain/presets';
import { formatClock } from '../../domain/time';
import type { IntervalBlock, TimerConfig, TimerKind } from '../../domain/types';
import { MAX_NAME_LENGTH, parseTimerDraft } from '../../domain/validation';
import type { ValidationIssue } from '../../domain/validation';
import type { MessageKey, Translate } from '../../i18n';
import type { AppContext, View } from '../context';
import { textField } from '../components/fields';
import type { Field } from '../components/fields';
import { h, setText } from '../dom';
import { describeIssue } from '../issues';
import { routeHash } from '../routes';
import type { Route } from '../routes';
import { BlocksEditor } from './blocks-editor';
import { EDITOR_FIELDS, ruleFor, specField } from './editor-fields';
import type { FieldSpec } from './editor-fields';

export type EditorRoute = Extract<Route, { name: 'new' | 'edit' }>;

interface InitialState {
  readonly name: string;
  readonly config: TimerConfig;
  readonly id: string | undefined;
}

async function loadInitial(ctx: AppContext, route: EditorRoute): Promise<InitialState | null> {
  const { t } = ctx.i18n;
  switch (route.name) {
    case 'new':
      return { name: t(`kind.${route.kind}`), config: defaultConfig(route.kind), id: undefined };
    case 'edit': {
      const saved = await ctx.library.get(route.id);
      return saved === undefined ? null : { name: saved.name, config: saved.config, id: saved.id };
    }
  }
}

function numericValues(config: TimerConfig): Record<string, number> {
  const source = config as unknown as Record<string, number>;
  return Object.fromEntries(
    EDITOR_FIELDS[config.kind].map((spec) => [spec.key, source[spec.key] ?? 0]),
  );
}

function saveErrorText(error: unknown, t: Translate): string {
  if (error instanceof LibraryFullError) {
    return t('error.libraryFull');
  }
  return error instanceof InvalidTimerError ? t('error.invalidShape') : t('error.storage');
}

/** Formulario dirigido por EDITOR_FIELDS, con validación en vivo contra FIELD_RULES. */
class EditorForm {
  readonly element: HTMLElement;
  private readonly t: Translate;
  private readonly kind: TimerKind;
  private readonly fields = new Map<string, Field>();
  private readonly nameField: Field;
  private readonly total = h('p', { class: 'editor__total' });
  private readonly generalError = h('p', {
    class: 'field__error',
    attrs: { role: 'alert', hidden: true },
  });
  private readonly status = h('p', { class: 'editor__status', attrs: { role: 'status' } });
  private readonly startButton: HTMLButtonElement;
  private readonly saveButton: HTMLButtonElement;
  private readonly confirmSaveButton: HTMLButtonElement;
  private readonly savePanel: HTMLElement;
  private readonly baseConfig: TimerConfig;
  private name: string;
  private id: string | undefined;
  private readonly values: Record<string, number>;
  private readonly blocks: BlocksEditor | null;

  constructor(
    private readonly ctx: AppContext,
    initial: InitialState,
    title: string,
  ) {
    this.t = ctx.i18n.t;
    this.kind = initial.config.kind;
    this.name = initial.name;
    this.id = initial.id;
    this.baseConfig = initial.config;
    this.values = numericValues(initial.config);
    this.nameField = textField({
      id: 'timer-name',
      label: this.t('editor.name'),
      value: this.name,
      maxLength: MAX_NAME_LENGTH,
      onInput: (value) => {
        this.name = value;
        this.refresh();
      },
    });
    EDITOR_FIELDS[this.kind].forEach((spec) => this.fields.set(spec.key, this.buildField(spec)));
    this.blocks = this.buildBlocks(initial.config);
    this.startButton = this.actionButton('editor.start', 'button button--primary', () => {
      this.start();
    });
    this.saveButton = this.actionButton('editor.save', 'button', () => {
      this.openSavePanel();
    });
    this.confirmSaveButton = this.actionButton('editor.save', 'button button--primary', () => {
      void this.save();
    });
    // El nombre solo se pide al guardar: hasta entonces no aporta nada.
    this.savePanel = h(
      'div',
      { class: 'editor__save', attrs: { hidden: true } },
      this.nameField.element,
      h(
        'div',
        { class: 'actions' },
        this.confirmSaveButton,
        this.actionButton('editor.cancel', 'button', () => {
          this.closeSavePanel();
        }),
      ),
    );
    this.element = this.buildLayout(title);
    this.refresh();
  }

  private actionButton(key: MessageKey, className: string, onClick: () => void): HTMLButtonElement {
    return h(
      'button',
      { class: className, attrs: { type: 'button' }, on: { click: onClick } },
      this.t(key),
    );
  }

  private buildBlocks(config: TimerConfig): BlocksEditor | null {
    if (config.kind !== 'custom') {
      return null;
    }
    return new BlocksEditor(
      this.t,
      config.blocks,
      (request) => specField(this.t, request),
      () => {
        this.refresh();
      },
    );
  }

  /** Acceso discreto al modo personalizado, sin recargar el editor sencillo de Intervalos. */
  private customizeButton(): HTMLElement | null {
    if (this.kind !== 'intervals') {
      return null;
    }
    return h(
      'button',
      {
        class: 'button button--ghost editor__customize',
        attrs: { type: 'button' },
        on: {
          click: () => {
            this.ctx.navigate(routeHash.newTimer('custom'));
          },
        },
      },
      `${this.t('editor.customize')} →`,
    );
  }

  /** Desde un personalizado nuevo se vuelve a Intervalos, de donde se llegó. */
  private backTarget(): string {
    return this.kind === 'custom' && this.id === undefined
      ? routeHash.newTimer('intervals')
      : routeHash.home;
  }

  private buildLayout(title: string): HTMLElement {
    const back = h(
      'button',
      {
        class: 'button button--ghost button--icon editor__back',
        attrs: { type: 'button', 'aria-label': this.t('editor.back') },
        on: {
          click: () => {
            this.ctx.navigate(this.backTarget());
          },
        },
      },
      '←',
    );
    return h(
      'section',
      { class: 'view editor' },
      h(
        'header',
        { class: 'view__header editor__header' },
        back,
        this.total,
        h('h1', { class: 'view__title sr-only', attrs: { tabindex: -1 } }, title),
      ),
      ...[...this.fields.values()].map((field) => field.element),
      this.blocks?.element,
      this.customizeButton(),
      this.generalError,
      h('div', { class: 'actions' }, this.startButton, this.saveButton),
      this.savePanel,
      this.status,
    );
  }

  private buildField(spec: FieldSpec): Field {
    return specField(this.t, {
      spec,
      id: `field-${spec.key}`,
      value: this.values[spec.key] ?? 0,
      rule: ruleFor(this.kind, spec.key),
      onChange: (next) => {
        this.values[spec.key] = next;
        this.refresh();
      },
    });
  }

  /**
   * Los campos que el editor no muestra (p. ej. el enfriamiento de Intervalos) conservan
   * el valor de partida, así que editar un temporizador antiguo no los pierde.
   */
  private draft(name: string = this.name): ReturnType<typeof parseTimerDraft> {
    const blocks: { blocks?: IntervalBlock[] } =
      this.blocks === null ? {} : { blocks: this.blocks.value };
    return parseTimerDraft({ name, config: { ...this.baseConfig, ...this.values, ...blocks } });
  }

  /** Para empezar sin guardar, el nombre es irrelevante: se usa el del tipo si falta. */
  private runDraft(): ReturnType<typeof parseTimerDraft> {
    return this.draft(this.name.trim() === '' ? this.t(`kind.${this.kind}`) : this.name);
  }

  private refresh(): void {
    const run = this.runDraft();
    const full = this.draft();
    const issues = full.ok ? [] : full.issues;
    this.showIssues(this.savePanel.hidden ? issues.filter((i) => i.field !== 'name') : issues);
    setText(this.total, run.ok ? this.totalText(run.value.config) : '');
    this.startButton.disabled = !run.ok;
    this.saveButton.disabled = !run.ok;
    this.confirmSaveButton.disabled = !full.ok;
    setText(this.status, '');
  }

  private openSavePanel(): void {
    this.savePanel.hidden = false;
    this.refresh();
    this.savePanel.querySelector('input')?.focus();
  }

  private closeSavePanel(): void {
    this.savePanel.hidden = true;
    this.refresh();
  }

  private showIssues(issues: readonly ValidationIssue[]): void {
    this.nameField.setError(null);
    this.fields.forEach((field) => {
      field.setError(null);
    });
    const general: string[] = [];
    const describe = (issue: ValidationIssue): string =>
      describeIssue(issue, this.t, issue.field.endsWith('Sec'));
    const rest = this.blocks === null ? issues : this.blocks.showIssues(issues, describe);
    rest.forEach((issue) => {
      const message = describe(issue);
      const target = issue.field === 'name' ? this.nameField : this.fields.get(issue.field);
      if (target === undefined) {
        general.push(message);
      } else {
        target.setError(message);
      }
    });
    this.generalError.hidden = general.length === 0;
    setText(this.generalError, general.join(' '));
  }

  private totalText(config: TimerConfig): string {
    const { totalMs } = compilePlan(config);
    return totalMs === null ? this.t('editor.totalOpen') : formatClock(totalMs);
  }

  private start(): void {
    const result = this.runDraft();
    if (result.ok) {
      this.ctx.pendingRun = result.value;
      this.ctx.navigate(routeHash.run);
    }
  }

  private async save(): Promise<void> {
    const result = this.draft();
    if (!result.ok) {
      return;
    }
    try {
      const saved = await this.ctx.library.save(result.value, this.id);
      this.id = saved.id;
      this.closeSavePanel();
      setText(this.status, this.t('editor.saved'));
    } catch (error) {
      setText(this.status, saveErrorText(error, this.t));
    }
  }
}

export async function createEditorView(ctx: AppContext, route: EditorRoute): Promise<View | null> {
  const initial = await loadInitial(ctx, route);
  if (initial === null) {
    return null;
  }
  const title = ctx.i18n.t(route.name === 'edit' ? 'editor.edit' : 'editor.new');
  return { element: new EditorForm(ctx, initial, title).element };
}
