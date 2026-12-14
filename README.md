# BoxTimer

Temporizador de intervalos para CrossFit y entrenamiento funcional, inspirado en _Timer Plus_.
Es una **PWA** (aplicación web instalable): un único código para **Android y iPhone**, funciona
**sin conexión**, **no tiene servidor ni base de datos** y **no recoge ningún dato**. El coste de
alojamiento y mantenimiento es 0 €.

## Funciones

| Tipo             | Para qué sirve                                                                                      |
| ---------------- | --------------------------------------------------------------------------------------------------- |
| **Intervalos**   | Preparación, trabajo, descanso, rondas, series, descanso entre series y enfriamiento (Tabata, HIIT) |
| **EMOM**         | Cada minuto (o el intervalo que quieras) en el minuto                                               |
| **For Time**     | Cronómetro con límite opcional y registro de vueltas                                                |
| **Cuenta atrás** | Descansos y tiempos simples                                                                         |
| **Cronómetro**   | Cuenta hacia arriba sin límite, con registro de vueltas; sin parámetros                             |

- Pantalla de inicio con una pastilla de color por tipo; el **Cronómetro** arranca directamente, sin configurar nada.
- Tiempos, rondas y series se eligen **deslizando ruedas**, sin teclado.
- **Tabata** incluido de serie en «Mis temporizadores» (10 s preparación, 8 × 20 s trabajo / 10 s descanso); es un temporizador más: se edita, reordena y borra, y no vuelve a aparecer si se elimina.
- Durante un entrenamiento por intervalos se muestran las **series** (izquierda) y **rondas** (derecha) que quedan.
- Los iconos de la app son PNG con fondo transparente y se generan con `python3 tools/generate-icons.py` a partir de `tools/icon-source.png`.
- Aviso al abrir la app cuando hay una versión nueva (Instalar / Cancelar).
- Guardar temporizadores propios y ordenarlos con las flechas y **compartirlos por enlace** con los compañeros (la configuración
  viaja en el fragmento `#` de la URL: nunca se envía a ningún servidor y se pide confirmación al abrirla).
- Pitidos de cuenta atrás y avisos de cambio de fase con el **sonido que elijas en Ajustes** (bocina, bocina de barco, campana de boxeo, cerdo o grito; [ver docs/SONIDOS.md](docs/SONIDOS.md)), más **voz** y **vibración** (esta última no existe en iPhone).
- **Pantalla siempre encendida** mientras la app está en primer plano (Screen Wake Lock) con aviso si el dispositivo no puede.
- Tema automático/oscuro/claro, botones grandes, vertical y horizontal.
- Español por defecto; inglés incluido; [añadir otro idioma](docs/ARQUITECTURA.md#añadir-un-idioma) lleva minutos.

## Requisitos del dispositivo

| Plataforma | Mínimo                                                | Cómo instalarla                                    |
| ---------- | ----------------------------------------------------- | -------------------------------------------------- |
| iPhone     | **iOS 16.4** (pantalla encendida en la app instalada) | Safari → Compartir → _Añadir a pantalla de inicio_ |
| Android    | Chrome reciente                                       | Chrome → menú → _Instalar aplicación_              |

> **Límite conocido (inherente a las PWA):** el aviso sonoro solo es fiable con la pantalla
> encendida. Por eso la app mantiene la pantalla activa mientras entrenas. Si el móvil está en
> ahorro de batería, el sistema puede negarlo; la app te lo indica en pantalla.

## Puesta en marcha

Requisitos: Node.js ≥ 22.12 (ver `.nvmrc`).

```bash
npm ci                 # instalación reproducible
npm run dev            # servidor de desarrollo
npm run check          # formato + lint + tipos + tests con cobertura + build
npm run e2e            # pruebas end-to-end (Chromium, sobre la build de producción)
```

Scripts útiles: `npm test`, `npm run test:watch`, `npm run lint`, `npm run format`, `npm run preview`.

## Publicación gratuita (GitHub Pages)

1. Crea un repositorio y sube el código a la rama `main`.
2. En _Settings → Pages_ elige **Source: GitHub Actions**.
3. Cada _push_ a `main` ejecuta `.github/workflows/deploy.yml` (lint + tests + build) y publica en
   `https://<usuario>.github.io/<repositorio>/`.

Comparte esa dirección con tus compañeros. Las actualizaciones llegan solas: la app avisa
("Hay una versión nueva disponible") y **nunca** se recarga a mitad de un entrenamiento.

Alternativa con cabeceras HTTP de seguridad completas: Cloudflare Pages o Netlify (ya está
preparado `public/_headers`). Ver [docs/CI-CD.md](docs/CI-CD.md).

## Documentación

- [Arquitectura y cómo extender la app](docs/ARQUITECTURA.md)
- [Seguridad: mapa OWASP ASVS, modelo de amenazas y pendientes](docs/SEGURIDAD.md)
- [CI/CD, calidad y herramientas gratuitas](docs/CI-CD.md)
- [Decisiones de diseño (ADR)](docs/adr)
- [Contribuir](CONTRIBUTING.md) · [Política de seguridad](SECURITY.md)

## Licencia

MIT (ver `LICENSE`). Cámbiala si prefieres otra antes de publicar.
