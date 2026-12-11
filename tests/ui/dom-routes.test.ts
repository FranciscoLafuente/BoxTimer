// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { MAX_SHARE_PAYLOAD_LENGTH } from '../../src/application/share';
import { h, setText } from '../../src/ui/dom';
import { parseRoute, routeHash } from '../../src/ui/routes';

describe('h() - constructor de DOM seguro', () => {
  it('inserta el texto como texto, nunca como HTML', () => {
    const element = h('p', {}, '<img src=x onerror=alert(1)>');
    expect(element.querySelector('img')).toBeNull();
    expect(element.textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it.each(['onclick', 'onerror', 'style', 'href', 'src', 'srcdoc', 'formaction'])(
    'rechaza el atributo no permitido %s',
    (name) => {
      expect(() => h('div', { attrs: { [name]: 'x' } })).toThrow(/no permitido/);
    },
  );

  it('admite atributos de la lista blanca y booleanos', () => {
    const button = h('button', {
      attrs: { type: 'button', 'aria-label': 'x', disabled: true, hidden: false },
    });
    expect(button.getAttribute('aria-label')).toBe('x');
    expect(button.disabled).toBe(true);
    expect(button.hasAttribute('hidden')).toBe(false);
  });

  it('registra manejadores de eventos con addEventListener', () => {
    const onClick = vi.fn();
    h('button', { on: { click: onClick } }).click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('ignora hijos nulos y falsos', () => {
    expect(h('div', {}, null, undefined, false, 'a').textContent).toBe('a');
  });

  it('setText solo escribe si cambia', () => {
    const element = h('p', {}, 'a');
    const first = element.firstChild;
    setText(element, 'a');
    expect(element.firstChild).toBe(first);
    setText(element, 'b');
    expect(element.textContent).toBe('b');
  });
});

describe('parseRoute', () => {
  it.each([
    ['', { name: 'home' }],
    ['#/', { name: 'home' }],
    ['#/ajustes', { name: 'settings' }],
    ['#/ejecutar', { name: 'run' }],
    ['#/nuevo/amrap', { name: 'new', kind: 'amrap' }],
    ['#/plantilla/tabata', { name: 'preset', id: 'tabata' }],
    ['#/editar/abc-123', { name: 'edit', id: 'abc-123' }],
    ['#/importar/abc_DEF-123', { name: 'import', payload: 'abc_DEF-123' }],
  ])('%j -> %j', (hash, expected) => {
    expect(parseRoute(hash)).toEqual(expected);
  });

  it.each([
    '#/nuevo/hack',
    '#/nuevo/constructor',
    '#/editar/../../etc',
    '#/editar/a b',
    '#/editar/<script>',
    '#/importar/' + 'a'.repeat(MAX_SHARE_PAYLOAD_LENGTH + 1),
    '#/importar/ab cd',
    '#/desconocida',
    '#/editar/a/b',
    '#/nuevo',
  ])('rechaza %j', (hash) => {
    expect(parseRoute(hash)).toEqual({ name: 'notFound' });
  });

  it('las rutas generadas por la app se interpretan igual', () => {
    expect(parseRoute(routeHash.newTimer('emom'))).toEqual({ name: 'new', kind: 'emom' });
    expect(parseRoute(routeHash.preset('rest60'))).toEqual({ name: 'preset', id: 'rest60' });
    expect(parseRoute(routeHash.edit('id-1'))).toEqual({ name: 'edit', id: 'id-1' });
    expect(parseRoute(routeHash.home)).toEqual({ name: 'home' });
  });
});
