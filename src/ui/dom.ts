/**
 * Constructor de DOM seguro por diseño (OWASP ASVS V1 - codificación y saneamiento):
 *  - el texto SIEMPRE se asigna como nodo de texto (nunca como HTML);
 *  - los atributos pasan por una lista blanca (sin `on*`, `style`, `href`, `src`…);
 *  - los manejadores de eventos se registran con addEventListener.
 */

export type Child = Node | string | null | undefined | false;

type Handlers = { [K in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[K]) => void };

export type AttributeValue = string | number | boolean;

export interface Props {
  readonly class?: string;
  readonly attrs?: Readonly<Record<string, AttributeValue>>;
  readonly on?: Handlers;
}

const ALLOWED_ATTRIBUTE =
  /^(aria-[a-z]+|data-[a-z-]+|role|type|id|name|value|min|max|step|inputmode|autocomplete|maxlength|for|disabled|hidden|checked|selected|title|lang|tabindex|rows|readonly|required|multiple|enterkeyhint|autocapitalize|spellcheck)$/;

export function setAttribute(element: Element, name: string, value: AttributeValue): void {
  if (!ALLOWED_ATTRIBUTE.test(name)) {
    throw new Error(`Atributo no permitido: ${name}`);
  }
  if (value === false) {
    element.removeAttribute(name);
  } else {
    element.setAttribute(name, value === true ? '' : String(value));
  }
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (props.class !== undefined) {
    element.className = props.class;
  }
  Object.entries(props.attrs ?? {}).forEach(([name, value]) => {
    setAttribute(element, name, value);
  });
  (Object.entries(props.on ?? {}) as [string, EventListener][]).forEach(([type, handler]) => {
    element.addEventListener(type, handler);
  });
  append(element, children);
  return element;
}

export function append(parent: Node, children: readonly Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) {
      continue;
    }
    parent.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
}

export function replaceChildren(parent: Element, ...children: Child[]): void {
  parent.replaceChildren();
  append(parent, children);
}

/** Asigna texto solo si cambia (evita reflujos y anuncios repetidos de lectores de pantalla). */
export function setText(element: Element, text: string): void {
  if (element.textContent !== text) {
    element.textContent = text;
  }
}
