# Arquitectura

## Capas y regla de dependencia

```
        ┌──────────────┐
        │     ui       │  vistas, router, DOM seguro, estilos
        └──────┬───────┘
┌──────────────┴───────┐
│    infrastructure    │  localStorage, Web Audio, voz, vibración, Wake Lock, compartir
└──────────────┬───────┘
        ┌──────┴───────┐
        │ application  │  sesión del temporizador, biblioteca, ajustes, compartir enlace + PUERTOS
        └──────┬───────┘
        ┌──────┴───────┐
        │    domain    │  tipos, compilación de planes, progreso, avisos, validación (puro)
        └──────────────┘            i18n: hoja independiente que usan ui e infrastructure
```

Las dependencias solo apuntan **hacia dentro**. No es una convención: lo hace cumplir ESLint
(`no-restricted-imports` por carpeta en `eslint.config.js`), así que un import prohibido rompe el CI.

| Carpeta              | Puede importar de               | Contenido                                                                                             |
| -------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `src/domain`         | solo `domain`                   | Lógica pura, sin navegador. 100 % determinista y testeable                                            |
| `src/application`    | `domain`, `i18n` (solo tipos)   | Casos de uso y **puertos** (`ports.ts`): `Clock`, `Scheduler`, `CueSink`, `ScreenAwake`, repositorios |
| `src/infrastructure` | `application`, `domain`, `i18n` | Adaptadores que implementan los puertos con APIs del navegador                                        |
| `src/ui`             | todo lo anterior                | Vistas y composición visual                                                                           |
| `src/main.ts`        | todo                            | **Raíz de composición**: único sitio donde se instancian las implementaciones                         |

## Cómo funciona un entrenamiento

1. `compilePlan(config)` (dominio) convierte la configuración en un **plan**: una lista plana de
   fases (`prepare`, `work`, `rest`, `setRest`, `cooldown`, `timer`) con sus instantes de inicio.
2. `stateAt(plan, elapsedMs)` es una **función pura**: dado el tiempo transcurrido devuelve fase,
   tiempo restante, ronda, etc.
3. `TimerSession` (aplicación) calcula `elapsed` **desde el reloj de pared** (`Date.now`), no
   contando ticks. Por eso no acumula deriva, sobrevive a que el navegador retrase los
   temporizadores y, si el móvil se bloquea unos segundos, al volver salta a la fase correcta.
4. `detectCues(anterior, siguiente)` (dominio) decide qué avisos tocan: inicio de fase, pitidos
   de los últimos segundos, fin. Si se saltan varias fases solo avisa de la actual.
5. `DeviceCuePlayer` (infraestructura) los presenta según los ajustes: sonido (grabaciones mp3 con Web Audio y pitidos de respaldo), voz
   (SpeechSynthesis) y vibración.

## Principios aplicados

- **S** (responsabilidad única): `plan.ts` compila, `progress.ts` calcula estado, `cues.ts` decide
  avisos, `session.ts` orquesta, `cue-presentation.ts` define sonidos. Ninguno hace dos cosas.
- **O** (abierto/cerrado): los tipos de temporizador son un registro `COMPILERS` en `plan.ts`; las
  traducciones, un catálogo en `i18n/index.ts`. Se añaden entradas, no se edita lógica existente.
- **L / I** (sustitución y segregación): puertos pequeños y específicos; los tests usan dobles
  (`FakeClock`, `FakeScheduler`, `CueRecorder`) que sustituyen a las implementaciones reales.
- **D** (inversión de dependencias): `TimerSession`, `TimerLibrary` y `SettingsStore` reciben sus
  dependencias por constructor; nunca llaman a `localStorage`, `Date` ni `document`.
- **DRY**: los límites de validación viven solo en `FIELD_RULES` (dominio) y el editor los lee;
  un test comprueba que `EDITOR_FIELDS` y `FIELD_RULES` coinciden.
- **KISS**: sin framework de UI ni librerías de estado (la app compila a ~54 kB). El DOM se
  construye con una función `h()` de 30 líneas.
- **Clean Code**: ESLint impone `complexity ≤ 10`, funciones ≤ 70 líneas, archivos ≤ 300,
  ≤ 4 parámetros, `strictTypeChecked` y TypeScript con `strict`, `noUncheckedIndexedAccess` y
  `exactOptionalPropertyTypes`.

## Cómo extender

### Añadir un tipo de temporizador (p. ej. «Boxeo»)

1. `domain/types.ts`: añade `BoxingConfig`, inclúyelo en `TimerConfig` y en `TimerKind`/`TIMER_KINDS`.
2. `domain/plan.ts`: escribe `compileBoxing` y añádelo a `COMPILERS` (el compilador de TypeScript
   te obliga: `Compilers` exige una entrada por tipo).
3. `domain/validation.ts`: añade sus campos a `FIELD_RULES` (también obligatorio por tipos).
4. `domain/presets.ts`: su entrada en `DEFAULTS` (obligatorio).
5. `ui/views/editor-fields.ts`: sus campos (un test falla si no coinciden con `FIELD_RULES`).
6. `i18n/es.ts` y `en.ts`: `kind.boxing`, `summary.boxing` y las etiquetas nuevas
   (un test falla si falta una clave en algún idioma); `ui/format.ts`: su resumen.

### Añadir un idioma

1. Copia `src/i18n/en.ts` a `fr.ts`, traduce y exporta `fr: Messages`.
2. `i18n/locales.ts`: añade `'fr'` a `Locale` y a `LOCALES`.
3. `i18n/index.ts`: añádelo a `CATALOGS`.
4. `application/settings.ts`: añádelo a `LANGUAGES`, y `language.fr` en los catálogos y en
   `LANGUAGE_OPTIONS` (`ui/views/settings.ts`).

`Messages` obliga a tener **todas** las claves, y los tests comprueban que no hay textos vacíos y
que los marcadores `{x}` coinciden entre idiomas.

### Cambiar el almacenamiento (p. ej. IndexedDB o la nube)

Implementa `TimerRepository` / `SettingsRepository` (`application/ports.ts`, ya son asíncronos)
y cámbialo en `main.ts`. Nada más se toca.

## Estructura de pruebas

| Tipo        | Dónde                                             | Qué cubre                                                                |
| ----------- | ------------------------------------------------- | ------------------------------------------------------------------------ |
| Unitarias   | `tests/domain`, `tests/application`, `tests/i18n` | Lógica pura, sesión con reloj falso, validación, compartir               |
| Adaptadores | `tests/infrastructure`                            | Storage (datos corruptos/manipulados), Wake Lock, audio, voz, compartir  |
| Vistas      | `tests/ui`                                        | DOM con jsdom: formularios, ejecución, importación segura, router        |
| E2E         | `e2e/`                                            | Chromium real sobre la build de producción: CSP, service worker, offline |

Cobertura mínima exigida en CI (`vitest.config.ts`): 80 % sentencias/funciones/líneas, 75 % ramas.
