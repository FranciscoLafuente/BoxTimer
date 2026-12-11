import { InvalidTimerError, LibraryFullError } from '../../application/library';
import { compilePlan } from '../../domain/plan';
import { defaultConfig, findPreset } from '../../domain/presets';
import { formatClock } from '../../domain/time';
import type { TimerConfig, TimerKind } from '../../domain/types';
import { MAX_NAME_LENGTH, parseTimerDraft } from '../../domain/validation';
import type { ValidationIssue } from '../../domain/validation';
import type { MessageKey, Translate } from '../../i18n';
import type { AppContext, View } from '../context';
import { countField, durationField, textField } from '../components/fields';
import type { Field } from '../components/fields';
import { h, setText } from '../dom';
import { describeIssue } from '../issues';
import { routeHash } from '../routes';
import type { Route } from '../routes';
import { EDITOR_FIELDS, ruleFor } from './editor-fields';
import type { FieldSpec } from './editor-fields';

export type EditorRoute = Extract<Route, { name: 'new' | 'preset' | 'edit' }>;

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
    case 'preset': {
      const preset = findPreset(route.id);
      return preset === undefined
        ? null
        : { name: t(`preset.${preset.id}` as MessageKey), config: preset.config, id: undefined };
    }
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
  private name: string;
  private id: string | undefined;
  private readonly values: Record<string, number>;

  constructor(
    private readonly ctx: AppContext,
    initial: InitialState,
    title: string,
  ) {
    this.t = ctx.i18n.t;
    this.kind = initial.config.kind;
    this.name = initial.name;
    this.id = initial.id;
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
    this.startButton = this.actionButton('editor.start', 'button button--primary', () => {
      this.start();
    });
    this.saveButton = this.actionButton('editor.save', 'button', () => {
      void this.save();
    });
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

  private buildLayout(title: string): HTMLElement {
    const back = h(
      'button',
      {
        class: 'button button--ghost',
        attrs: { type: 'button' },
        on: {
          click: () => {
            this.ctx.navigate(routeHash.home);
          },
        },
      },
      `← ${this.t('editor.back')}`,
    );
    return h(
      'section',
      { class: 'view editor' },
      h(
        'header',
        { class: 'view__header' },
        back,
        h('h1', { class: 'view__title', attrs: { tabindex: -1 } }, title),
      ),
      h('p', { class: 'editor__kind' }, this.t(`kind.${this.kind}`)),
      this.nameField.element,
      ...[...this.fields.values()].map((field) => field.element),
      this.total,
      this.generalError,
      h('div', { class: 'actions' }, this.startButton, this.saveButton),
      this.status,
    );
  }

  private buildField(spec: FieldSpec): Field {
    const rule = ruleFor(this.kind, spec.key);
    const base = { id: `field-${spec.key}`, label: this.t(spec.labelKey) };
    const value = this.values[spec.key] ?? 0;
    const onChange = (next: number): void => {
      this.values[spec.key] = next;
      this.refresh();
    };
    if (spec.type === 'duration') {
      return durationField({
        ...base,
        seconds: value,
        minutesLabel: this.t('editor.minutes'),
        secondsLabel: this.t('editor.seconds'),
        onChange,
      });
    }
    return countField({
      ...base,
      value,
      min: rule.min,
      max: rule.max,
      decreaseLabel: this.t('editor.decrease'),
      increaseLabel: this.t('editor.increase'),
      onChange,
    });
  }

  private draft(): ReturnType<typeof parseTimerDraft> {
    return parseTimerDraft({ name: this.name, config: { kind: this.kind, ...this.values } });
  }

  private refresh(): void {
    const result = this.draft();
    this.showIssues(result.ok ? [] : result.issues);
    setText(this.total, result.ok ? this.totalText(result.value.config) : '');
    this.startButton.disabled = !result.ok;
    this.saveButton.disabled = !result.ok;
    setText(this.status, '');
  }

  private showIssues(issues: readonly ValidationIssue[]): void {
    this.nameField.setError(null);
    this.fields.forEach((field) => {
      field.setError(null);
    });
    const general: string[] = [];
    issues.forEach((issue) => {
      const message = describeIssue(issue, this.t, issue.field.endsWith('Sec'));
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
    const value = totalMs === null ? this.t('editor.totalOpen') : formatClock(totalMs);
    return `${this.t('editor.total')}: ${value}`;
  }

  private start(): void {
    const result = this.draft();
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
