# ADR 0004 — CSP estricta y construcción de DOM segura por diseño

- **Estado:** aceptada

## Contexto

La app muestra texto que puede venir de un tercero (nombre en un enlace compartido o en
`localStorage` manipulado). El riesgo principal es el XSS. El objetivo del proyecto es seguir
OWASP ASVS con rigor (ver `docs/SEGURIDAD.md`).

## Decisión

1. **Defensa en profundidad**: el XSS se previene en dos capas independientes.
   - _Código_: el DOM se construye con `h()` (`src/ui/dom.ts`): el texto siempre entra como nodo
     de texto y solo se admiten atributos de una lista blanca (sin `on*`, `style`, `href`, `src`).
     ESLint prohíbe `innerHTML`, `eval` y similares.
   - _Navegador_: **CSP** `default-src 'none'` con `script-src 'self'` y `style-src 'self'`:
     sin `unsafe-inline` ni `unsafe-eval`.
2. **Sin estilos en línea**: los valores dinámicos (p. ej. progreso) se aplican con
   `style.setProperty`, que la CSP permite, y las variaciones se expresan con atributos `data-*`.
3. `assetsInlineLimit: 0` en Vite: ningún recurso se convierte en `data:`.
4. La CSP se **inyecta en la build** (no en desarrollo, donde Vite necesita scripts en línea) como
   `<meta>`, y además se publica en `public/_headers` para hosts que admiten cabeceras (añade
   `frame-ancestors`, que una `<meta>` no puede expresar).
5. **Validación por lista blanca** en cada frontera de entrada (formulario, `localStorage`, enlace):
   un único `FIELD_RULES` (DRY) define tipos y rangos.

## Consecuencias

- (+) Un fallo en una capa no basta para explotar la app; hay tests de ambas (unitarios y E2E, que
  además comprueban que no hay violaciones de CSP en una sesión real).
- (−) Hay que respetar la regla «sin estilos en línea» al escribir UI nueva (el lint y la CSP lo
  detectan pronto).
- (−) En GitHub Pages no se puede enviar `frame-ancestors` ni HSTS propios; ver pendientes en
  `docs/SEGURIDAD.md`.
