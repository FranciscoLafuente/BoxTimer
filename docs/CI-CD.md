# CI/CD y herramientas de calidad

Todo es **gratuito** para repositorios públicos de GitHub (y casi todo para privados con los
minutos incluidos).

## Flujos de trabajo (`.github/workflows`)

| Archivo        | Cuándo                 | Qué hace                                                                                                   |
| -------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| `ci.yml`       | push a `main`, cada PR | Formato → lint → tipos → tests con umbral de cobertura → build. E2E con Chromium. `npm audit` + firmas     |
| `security.yml` | push, PR y cada lunes  | CodeQL (`security-extended`), Semgrep (OWASP Top 10), Gitleaks (historial), revisión de dependencias en PR |
| `sonar.yml`    | opcional (ver abajo)   | Análisis de SonarCloud con cobertura                                                                       |
| `deploy.yml`   | push a `main` / manual | Lint + tests + build con `BASE_PATH` y publicación en GitHub Pages                                         |

Medidas de endurecimiento comunes: `permissions: contents: read` por defecto (los permisos de
escritura se dan solo al job que los necesita), `persist-credentials: false`, `npm ci
--ignore-scripts`, `concurrency` para cancelar ejecuciones obsoletas y `timeout-minutes` en cada job.

## Activar los controles en GitHub (una vez)

1. **Settings → Pages → Source: GitHub Actions.**
2. **Settings → Branches → proteger `main`**: exigir PR, que pasen `quality`, `e2e`, `dependencies` y
   `codeql`, y rama actualizada.
3. **Settings → Code security**: activar _Dependabot alerts_, _Dependabot security updates_ y
   _Secret scanning_ + _Push protection_.
4. Activar la autenticación en dos pasos en tu cuenta.

## SonarCloud (opcional, gratuito en repositorios públicos)

1. Entra en <https://sonarcloud.io> con GitHub e importa el repositorio.
2. Copia tu organización y clave de proyecto a `sonar-project.properties`.
3. En GitHub: secreto `SONAR_TOKEN` (Settings → Secrets and variables → Actions) y variable
   `SONAR_ENABLED=true`.
4. Desactiva en SonarCloud el _Automatic Analysis_ (para que mande el análisis con cobertura del CI).

Alternativa autoalojada: _SonarQube Community Edition_ en Docker; el mismo
`sonar-project.properties` sirve (cambiando el host y usando el escáner correspondiente).

## Qué mide cada herramienta

| Herramienta                                                | Detecta                                                                   |
| ---------------------------------------------------------- | ------------------------------------------------------------------------- |
| ESLint (`strictTypeChecked`, `security`, `no-unsanitized`) | Errores de tipos, código inseguro, complejidad, reglas de capas           |
| TypeScript `strict`                                        | Nulos, índices fuera de rango, opcionales mal usados                      |
| Vitest + v8                                                | Regresiones; umbral de cobertura                                          |
| Playwright                                                 | Flujos reales en navegador, CSP, offline                                  |
| CodeQL / Semgrep                                           | Vulnerabilidades (XSS, inyección, uso inseguro de APIs)                   |
| `npm audit` + firmas                                       | CVE y procedencia de paquetes                                             |
| Dependabot                                                 | PRs automáticos de actualización (npm y acciones), semanales              |
| Gitleaks                                                   | Secretos subidos por error                                                |
| SBOM (CycloneDX)                                           | Inventario de componentes, generado en cada build y subido como artefacto |

## Alojamiento alternativo (con cabeceras HTTP)

**Cloudflare Pages** (gratis): conecta el repositorio, _build command_ `npm run build`, _output_
`dist`, variable `NODE_VERSION=22`. `public/_headers` se aplica automáticamente. No hace falta
`BASE_PATH` (se sirve en la raíz).

## Ideas para más adelante

- Lighthouse CI (rendimiento, accesibilidad, PWA) como paso de PR.
- Pruebas de accesibilidad automáticas con `@axe-core/playwright`.
- Pruebas visuales (capturas de Playwright) para detectar regresiones de diseño.
- Versionado y _changelog_ automáticos con `release-please`.
- Historial de entrenamientos (requiere decidir dónde guardarlo; ver `docs/adr/0004`).
