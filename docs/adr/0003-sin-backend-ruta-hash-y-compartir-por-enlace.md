# ADR 0003 — Sin backend, rutas con `#` y compartir por enlace

- **Estado:** aceptada

## Contexto

Hay que compartir temporizadores entre compañeros sin cuentas, sin servidor y sin coste, y la app
debe poder alojarse en un hosting estático (GitHub Pages) que no permite reescritura de rutas.

## Decisión

- **Router por _hash_** (`#/ajustes`, `#/editar/<id>`…): funciona en cualquier hosting estático y
  al recargar no devuelve un 404.
- **Compartir = enlace** con la configuración en el fragmento: JSON versionado (`v: 1`) →
  _base64url_ → `#/importar/<payload>`. El fragmento **no se envía al servidor**, así que no hay
  datos en registros ni terceros.
- El receptor ve una **pantalla de confirmación** antes de guardar; el contenido se revalida con
  la misma lista blanca que el formulario (ver `docs/SEGURIDAD.md`, amenazas 1–3).
- Datos en `localStorage` con **sobre versionado** (`boxtimer:v1:*`) para poder migrar.

## Alternativas descartadas

- _Backend + cuentas_: coste y superficie de ataque; innecesarios para este caso.
- _Códigos QR_: añaden una dependencia o código propio; el enlace ya se comparte por mensajería.
- _History API_ (rutas sin `#`): requiere configuración del servidor.

## Consecuencias

- (+) Cero infraestructura, cero datos personales, cero cuentas.
- (−) Los datos viven solo en el dispositivo: cambiar de móvil obliga a reimportar por enlace.
  Si se quisiera sincronización o historial, habría que añadir un backend y revisar entonces el
  nivel de ASVS (hoy no aplican autenticación ni sesiones). El puerto `TimerRepository` ya es
  asíncrono para facilitarlo.
- (−) Un enlace muy largo puede ser rechazado por aplicaciones de mensajería; por eso hay un tope
  de 2048 caracteres.
