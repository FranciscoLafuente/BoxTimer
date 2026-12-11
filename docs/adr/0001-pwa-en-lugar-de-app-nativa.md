# ADR 0001 — PWA en lugar de aplicación nativa

- **Estado:** aceptada
- **Contexto:** se necesita una app para Android e iPhone, para compartir con compañeros de
  CrossFit, con **coste de mantenimiento 0**.

## Opciones

| Opción                                  | Coste                                             | Mantenimiento                                                | Veredicto     |
| --------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------ | ------------- |
| Nativa (Swift + Kotlin)                 | Apple Developer ≈ 99 €/año; Google ≈ 25 $ una vez | Dos bases de código, revisiones de tienda                    | Descartada    |
| Multiplataforma (Flutter, React Native) | Igual que la anterior (tiendas)                   | Una base de código, pero con tiendas y SDK que cambian       | Descartada    |
| **PWA (web instalable)**                | **0 €** (GitHub Pages / Cloudflare Pages)         | Un solo código, se actualiza sola, se comparte con un enlace | **Elegida**   |
| PWA + Capacitor (envoltorio)            | Tiendas (como las nativas)                        | Permite alarmas en segundo plano                             | Camino futuro |

## Decisión

PWA de una sola página, sin servidor, sin cuentas y con almacenamiento local.

## Consecuencias

- (+) Sin cuotas, sin revisión de tiendas, sin servidor que mantener ni atacar.
- (+) Funciona sin conexión gracias al service worker.
- (−) **No hay avisos en segundo plano** en iPhone: el temporizador solo es fiable con la pantalla
  encendida. Es aceptable para este caso de uso y se compensa con Screen Wake Lock (ADR 0002).
- (−) La vibración no existe en iOS Safari; el sonido y la voz sí.
- Si algún día se necesitan alarmas con la pantalla bloqueada, la arquitectura por puertos permite
  envolver la misma app con Capacitor y sustituir `CueSink`/`ScreenAwake` por plugins nativos.
