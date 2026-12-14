import { h, setText } from '../dom';

/** Número grande con su etiqueta debajo; se oculta por completo si el contador no aplica. */
export class CounterBox {
  readonly element: HTMLElement;
  private readonly value = h('span', { class: 'runner__counter-value' });

  constructor(className: string, label: string) {
    this.element = h(
      'div',
      { class: `runner__counter ${className}` },
      this.value,
      h('span', { class: 'runner__counter-label' }, label),
    );
  }

  update(count: number | null): void {
    this.element.hidden = count === null;
    setText(this.value, count === null ? '' : String(count));
  }
}
