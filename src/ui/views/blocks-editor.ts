import type { IntervalBlock } from '../../domain/types';
import { MAX_BLOCKS } from '../../domain/validation';
import type { ValidationIssue } from '../../domain/validation';
import type { Translate } from '../../i18n';
import type { Field } from '../components/fields';
import { iconButton } from '../components/icon-button';
import { h, replaceChildren } from '../dom';
import { BLOCK_FIELDS, blockRuleFor } from './editor-fields';
import type { SpecFieldRequest } from './editor-fields';

export type FieldFactory = (request: SpecFieldRequest) => Field;

type BlockValues = Record<keyof IntervalBlock, number>;

const BLOCK_ISSUE = /^blocks\.(\d+)\.(\w+)$/;

/**
 * Lista editable de series para los intervalos personalizados: cada serie tiene sus
 * rondas, trabajo, descanso y el descanso que la separa de la siguiente.
 */
export class BlocksEditor {
  readonly element = h('div', { class: 'blocks' });
  private readonly blocks: BlockValues[];
  private readonly fields = new Map<string, Field>();

  constructor(
    private readonly t: Translate,
    initial: readonly IntervalBlock[],
    private readonly makeField: FieldFactory,
    private readonly onChange: () => void,
  ) {
    this.blocks = initial.map((block) => ({ ...block }));
    this.render();
  }

  get value(): IntervalBlock[] {
    return this.blocks.map((block) => ({ ...block }));
  }

  /** Muestra los errores de cada serie y devuelve los que no pertenecen a ningún campo. */
  showIssues(
    issues: readonly ValidationIssue[],
    describe: (issue: ValidationIssue) => string,
  ): ValidationIssue[] {
    this.fields.forEach((field) => {
      field.setError(null);
    });
    return issues.filter((issue) => {
      const match = BLOCK_ISSUE.exec(issue.field);
      const field =
        match === null ? undefined : this.fields.get(`${match[1] ?? ''}.${match[2] ?? ''}`);
      field?.setError(describe(issue));
      return field === undefined;
    });
  }

  private render(): void {
    this.fields.clear();
    const cards = this.blocks.map((block, index) => this.card(block, index));
    const add = h(
      'button',
      {
        class: 'button button--ghost blocks__add',
        attrs: { type: 'button', disabled: this.blocks.length >= MAX_BLOCKS },
        on: {
          click: () => {
            const last = this.blocks[this.blocks.length - 1];
            if (last !== undefined) {
              this.blocks.push({ ...last });
              this.changed();
            }
          },
        },
      },
      `+ ${this.t('editor.addBlock')}`,
    );
    replaceChildren(this.element, ...cards, add);
  }

  private changed(): void {
    this.render();
    this.onChange();
  }

  private card(block: BlockValues, index: number): HTMLElement {
    const n = index + 1;
    const isLast = index === this.blocks.length - 1;
    const duplicate = iconButton(
      'duplicate',
      this.t('editor.duplicateBlock', { n }),
      'block__duplicate',
      () => {
        this.blocks.splice(index + 1, 0, { ...block });
        this.changed();
      },
    );
    duplicate.disabled = this.blocks.length >= MAX_BLOCKS;
    const remove =
      this.blocks.length > 1
        ? iconButton('close', this.t('editor.removeBlock', { n }), 'block__remove', () => {
            this.blocks.splice(index, 1);
            this.changed();
          })
        : null;
    const specs = BLOCK_FIELDS.filter((spec) => !(isLast && spec.key === 'blockRestSec'));
    const fields = specs.map((spec) => {
      const key = spec.key as keyof IntervalBlock;
      const field = this.makeField({
        spec,
        id: `field-b${n}-${key}`,
        value: block[key],
        rule: blockRuleFor(key),
        onChange: (next) => {
          block[key] = next;
          this.onChange();
        },
      });
      this.fields.set(`${index}.${key}`, field);
      return field.element;
    });
    return h(
      'section',
      { class: 'block', attrs: { 'aria-label': this.t('editor.block', { n }) } },
      h(
        'header',
        { class: 'block__header' },
        duplicate,
        h('h2', { class: 'block__title' }, this.t('editor.block', { n })),
        remove,
      ),
      ...fields,
    );
  }
}
