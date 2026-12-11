import type { AppContext, View } from './context';
import { parseRoute, routeHash } from './routes';
import type { Route } from './routes';
import { createEditorView } from './views/editor';
import { createHomeView } from './views/home';
import { createImportView } from './views/import';
import { createRunnerView } from './views/runner';
import { createSettingsView } from './views/settings';

async function createView(ctx: AppContext, route: Route): Promise<View | null> {
  switch (route.name) {
    case 'home':
      return createHomeView(ctx);
    case 'settings':
      return createSettingsView(ctx);
    case 'new':
    case 'preset':
    case 'edit':
      return createEditorView(ctx, route);
    case 'run':
      return createRunnerView(ctx);
    case 'import':
      return createImportView(ctx, route.payload);
    case 'notFound':
      return null;
  }
}

/** Router por hash: funciona en hosting estático sin reglas de reescritura. */
export class Router {
  private current: View | null = null;
  /** Evita que una vista lenta pise a otra más reciente. */
  private token = 0;

  constructor(
    private readonly ctx: AppContext,
    private readonly outlet: HTMLElement,
  ) {}

  start(): void {
    window.addEventListener('hashchange', () => {
      void this.render();
    });
    void this.render();
  }

  /** Vuelve a dibujar la ruta actual (p. ej. tras cambiar el idioma). */
  refresh(): Promise<void> {
    return this.render();
  }

  private async render(): Promise<void> {
    const ticket = ++this.token;
    const view = await createView(this.ctx, parseRoute(window.location.hash));
    if (ticket !== this.token) {
      view?.dispose?.();
      return;
    }
    this.current?.dispose?.();
    this.current = view;
    if (view === null) {
      this.ctx.navigate(routeHash.home);
      return;
    }
    this.outlet.replaceChildren(view.element);
    view.element.querySelector<HTMLElement>('h1')?.focus();
    window.scrollTo(0, 0);
  }
}
