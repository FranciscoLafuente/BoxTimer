# Seguridad

Referencia: **OWASP ASVS 5.0** (17 capítulos). Nivel objetivo: **Nivel 1 completo** en los
capítulos aplicables, más controles de **Nivel 2** donde tienen sentido para una aplicación sin
cuentas ni servidor.

> Es una **autoevaluación**, no una certificación. No cita identificadores de requisito concretos
> para no inducir a error: la correspondencia es por capítulo/sección. Antes de una auditoría
> formal conviene revisar requisito por requisito.

## Por qué ese nivel

BoxTimer no tiene autenticación, sesiones, servidor, base de datos, subidas de archivos ni datos
personales. La superficie de ataque real es pequeña y se reduce a:

1. **Entradas no confiables**: formularios, `localStorage` (editable por quien tenga el dispositivo
   o por otra extensión) y **enlaces compartidos** (los crea otra persona).
2. **Inyección en el DOM** (XSS) al mostrar nombres de temporizadores.
3. **Cadena de suministro**: dependencias npm y acciones de GitHub.
4. **Integridad de lo que se sirve** (hosting, service worker).

El Nivel 1 cubre lo básico; no se pretende Nivel 3 (aplicaciones críticas).

## Mapa por capítulos de ASVS 5.0

| Cap.   | Tema                                               | Aplica | Control implementado                                                                                                                                                                                                                                  | Dónde                                               |
| ------ | -------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| V1     | Codificación y saneamiento                         | Sí     | El texto se inserta **siempre como nodo de texto**; `h()` rechaza `on*`, `style`, `href`, `src`; sin `innerHTML`; ESLint `no-unsanitized` + `no-eval`                                                                                                 | `ui/dom.ts`, `eslint.config.js`                     |
| V2     | Validación y lógica de negocio                     | Sí     | Lista blanca de campos, tipos enteros y rangos; límites de intervalos totales y de 24 h; nombre saneado (sin caracteres de control ni marcas bidireccionales); se ignoran propiedades heredadas (`__proto__`)                                         | `domain/validation.ts`                              |
| V3     | Seguridad del frontend web                         | Sí     | **CSP estricta** (`default-src 'none'`, sin `unsafe-inline` ni `unsafe-eval`); sin scripts ni estilos en línea; `Referrer-Policy: no-referrer`; `X-Content-Type-Options`; `frame-ancestors 'none'` (en hosts con cabeceras); sin recursos de terceros | `vite.config.ts`, `index.html`, `public/_headers`   |
| V4     | API y servicios web                                | N/A    | No hay API ni peticiones de red de la app                                                                                                                                                                                                             | —                                                   |
| V5     | Manejo de archivos                                 | N/A    | No hay subidas ni descargas                                                                                                                                                                                                                           | —                                                   |
| V6–V10 | Autenticación, sesión, autorización, tokens, OAuth | N/A    | No hay cuentas ni sesiones. Tampoco cookies                                                                                                                                                                                                           | —                                                   |
| V11    | Criptografía                                       | Mínimo | Solo `crypto.randomUUID()` (CSPRNG) para identificadores; nada que cifrar                                                                                                                                                                             | `infrastructure/system.ts`                          |
| V12    | Comunicación segura                                | Sí     | Solo se sirve por HTTPS (Pages/Cloudflare); contexto seguro obligatorio para service worker y `randomUUID`; HSTS en `_headers`                                                                                                                        | `public/_headers`                                   |
| V13    | Configuración                                      | Sí     | Sin secretos en el repositorio (Gitleaks en CI); versiones **exactas** de dependencias (`save-exact`) + `package-lock.json`; `npm ci --ignore-scripts`; permisos mínimos en los workflows                                                             | `.npmrc`, `.github/workflows`                       |
| V14    | Protección de datos                                | Sí     | Cero datos personales, cero telemetría, cero cookies. Lo único guardado (temporizadores y ajustes) se queda en el dispositivo. Los enlaces compartidos usan el fragmento `#`, que no viaja al servidor                                                | `infrastructure/storage.ts`, `application/share.ts` |
| V15    | Codificación y arquitectura seguras                | Sí     | Capas con dependencias impuestas por lint; TypeScript estricto; análisis estático (CodeQL, Semgrep, ESLint security); SCA (npm audit, firmas, Dependabot, revisión de dependencias); SBOM CycloneDX                                                   | `.github/workflows`, `eslint.config.js`             |
| V16    | Registro y gestión de errores                      | Sí     | Errores controlados y mensajes genéricos al usuario (sin trazas); datos corruptos se descartan sin romper la app; nada sensible que registrar                                                                                                         | `infrastructure/storage.ts`, `ui/views`             |
| V17    | WebRTC                                             | N/A    | No se usa                                                                                                                                                                                                                                             | —                                                   |

## Modelo de amenazas (resumen)

| #   | Amenaza                                                          | Mitigación                                                                                                   | Prueba que lo demuestra                                 |
| --- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| 1   | XSS mediante un nombre en un enlace compartido (`<img onerror>`) | Texto como nodo de texto + CSP sin scripts en línea + confirmación antes de guardar                          | `tests/ui/views.test.ts`, `e2e/app.spec.ts`             |
| 2   | Enlace con configuración gigantesca (DoS por memoria/CPU)        | Payload ≤ 2048 caracteres, ≤ 500 intervalos, ≤ 24 h; rangos por campo                                        | `tests/application/share.test.ts`, `validation.test.ts` |
| 3   | Contaminación de prototipo vía JSON (`__proto__`)                | Solo se leen propiedades propias conocidas; el objeto resultante se construye desde cero                     | `tests/domain/validation.test.ts`                       |
| 4   | `localStorage` manipulado                                        | Cada entrada se revalida al leer; las inválidas se descartan; tope de 1 MB antes de `JSON.parse`             | `tests/infrastructure/storage.test.ts`                  |
| 5   | Ruta/ID malicioso en la URL (`#/editar/../x`)                    | `parseRoute` valida con expresiones regulares y lista blanca de tipos                                        | `tests/ui/dom-routes.test.ts`                           |
| 6   | Suplantación con caracteres bidireccionales en nombres           | `sanitizeName` elimina categorías Unicode `Cc` y `Cf`                                                        | `tests/domain/validation.test.ts`                       |
| 7   | Dependencia npm comprometida                                     | Versiones exactas, `--ignore-scripts`, `npm audit signatures`, Dependabot, dependency-review, SBOM           | `.github/workflows/ci.yml`, `security.yml`              |
| 8   | Acción de GitHub comprometida                                    | Permisos mínimos por job, `persist-credentials: false`, Dependabot. **Pendiente: fijar por SHA** (ver abajo) | —                                                       |
| 9   | Service worker sirviendo una versión vieja/manipulada            | Mismo origen, HTTPS, `no-cache` en `sw.js`, actualización por aviso (no recarga a mitad de sesión)           | `e2e/app.spec.ts`                                       |

## Pendientes y recomendaciones (honestidad primero)

1. **Fijar las acciones de GitHub por SHA de commit.** Hoy usan etiquetas de versión mayor
   (`@v4`) porque en el entorno donde se generó el proyecto no había acceso a la API de GitHub para
   resolver los SHA. Es la mejora de seguridad pendiente más valiosa. Para cada acción:
   `gh api repos/OWNER/REPO/commits/TAG --jq .sha` y escribir `uses: OWNER/REPO@<sha> # TAG`.
   Dependabot seguirá actualizándolas igual.
2. **Cabeceras HTTP completas.** GitHub Pages no permite cabeceras propias: allí la CSP va en
   `<meta>` y no puede incluir `frame-ancestors` (anti-_clickjacking_). Para tenerlas todas, usa
   Cloudflare Pages o Netlify (`public/_headers` ya está listo).
3. **Trusted Types** (`require-trusted-types-for 'script'`): la app ya no usa sinks peligrosos, así
   que es viable; se dejó fuera por no poder probar el registro del service worker bajo esa
   directiva en todos los navegadores.
4. **Protección de rama `main`** (exigir CI verde y revisión) y **autenticación en dos pasos** en la
   cuenta de GitHub: configuración del repositorio, no del código.
5. **Revisión humana formal** requisito a requisito del ASVS si algún día manejas datos personales,
   cuentas o un servidor: el Nivel 1 actual deja de ser suficiente.
6. **`npm audit signatures` es informativo, no bloqueante.** Hoy falla con `EMISSINGSIGNATUREKEY`
   en `@vitest/istanbul-lib-report` (no encuentra la clave pública de su atestación). No indica una
   firma inválida, pero impide usarlo como barrera. Al actualizar vitest, vuelve a probarlo y, si
   pasa, quita `continue-on-error` en `.github/workflows/ci.yml`.

## Verificación continua

- `npm run lint`: reglas `security/*`, `no-unsanitized/*`, `no-eval`, `no-script-url`.
- `npm audit --audit-level=high` y `npm audit signatures` en cada CI.
- CodeQL (`security-extended`) y Semgrep (`p/typescript`, `p/owasp-top-ten`) en cada PR y cada lunes.
- Gitleaks sobre todo el historial.
- Los tests de seguridad listados arriba forman parte de la suite normal: si alguien debilita un
  control, el CI falla.
