import type { TimerKind } from '../domain/types';
import { TIMER_KINDS } from '../domain/types';
import { MAX_SHARE_PAYLOAD_LENGTH } from '../application/share';

export type Route =
  | { readonly name: 'home' }
  | { readonly name: 'settings' }
  | { readonly name: 'new'; readonly kind: TimerKind }
  | { readonly name: 'preset'; readonly id: string }
  | { readonly name: 'edit'; readonly id: string }
  | { readonly name: 'run' }
  | { readonly name: 'import'; readonly payload: string }
  | { readonly name: 'notFound' };

const ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/;
const PAYLOAD_PATTERN = /^[A-Za-z0-9_-]+$/;

export const routeHash = {
  home: '#/',
  settings: '#/ajustes',
  run: '#/ejecutar',
  newTimer: (kind: TimerKind): string => `#/nuevo/${kind}`,
  preset: (id: string): string => `#/plantilla/${id}`,
  edit: (id: string): string => `#/editar/${id}`,
} as const;

function parseWithArgument(section: string, argument: string): Route {
  switch (section) {
    case 'nuevo': {
      const kind = TIMER_KINDS.find((candidate) => candidate === argument);
      return kind === undefined ? { name: 'notFound' } : { name: 'new', kind };
    }
    case 'plantilla':
      return ID_PATTERN.test(argument) ? { name: 'preset', id: argument } : { name: 'notFound' };
    case 'editar':
      return ID_PATTERN.test(argument) ? { name: 'edit', id: argument } : { name: 'notFound' };
    case 'importar':
      return argument.length <= MAX_SHARE_PAYLOAD_LENGTH && PAYLOAD_PATTERN.test(argument)
        ? { name: 'import', payload: argument }
        : { name: 'notFound' };
    default:
      return { name: 'notFound' };
  }
}

/** Convierte location.hash en una ruta tipada. Toda entrada de la URL se valida aquí. */
export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  if (path === '') {
    return { name: 'home' };
  }
  if (path === 'ajustes') {
    return { name: 'settings' };
  }
  if (path === 'ejecutar') {
    return { name: 'run' };
  }
  const [section = '', argument = '', ...rest] = path.split('/');
  return rest.length > 0 ? { name: 'notFound' } : parseWithArgument(section, argument);
}
