# Contribuir

## Antes de empezar

```bash
nvm use            # Node 22 (ver .nvmrc)
npm ci
npm run dev
```

## Flujo

1. Crea una rama desde `main` (`feat/…`, `fix/…`, `docs/…`).
2. Escribe **primero el test** cuando sea lógica (dominio y aplicación se prueban sin navegador).
3. Antes de abrir la PR, ejecuta `npm run check` (y `npm run e2e` si tocaste la interfaz o la
   configuración de seguridad). Es exactamente lo que ejecuta el CI.
4. Haz PR pequeñas y con una sola finalidad. El CI debe estar en verde para fusionar.

## Reglas de código

| Regla                                             | Cómo se hace cumplir                                   |
| ------------------------------------------------- | ------------------------------------------------------ |
| Capas: `domain ← application ← infrastructure/ui` | ESLint (`no-restricted-imports`)                       |
| TypeScript estricto, sin `any`                    | `tsc` + `typescript-eslint` `strictTypeChecked`        |
| Funciones cortas, complejidad ≤ 10                | ESLint (`complexity`, `max-lines-per-function`)        |
| Sin `innerHTML`, `eval`, estilos en línea         | ESLint + CSP                                           |
| Sin números/cadenas mágicas duplicadas            | Revisión (DRY): una única fuente de verdad             |
| Formato                                           | Prettier (`npm run format`)                            |
| Textos visibles                                   | Siempre por i18n (`t('clave')`); nada literal en la UI |
| Cobertura                                         | Umbral en `vitest.config.ts` (80/75/80/80)             |

Cómo añadir un tipo de temporizador o un idioma: [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md#cómo-extender).

## Dependencias

Cada dependencia nueva aumenta la superficie de ataque. Antes de añadirla pregúntate si 20 líneas
propias lo resuelven. Si la añades: versión **exacta** (ya lo hace `.npmrc`), mantenimiento
activo, y justifícala en la PR. Ejecuta `npm audit` y `npm audit signatures`.

## Mensajes de commit

Imperativo y breve: `Añade temporizador EMOM`, `Corrige el salto de fase al reanudar`.

## Seguridad

Las vulnerabilidades se notifican en privado: ver [SECURITY.md](SECURITY.md).
