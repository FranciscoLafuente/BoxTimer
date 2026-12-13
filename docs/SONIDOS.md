# Sonidos

Los avisos de trabajo, descanso y final usan **grabaciones reales** que se eligen en
Ajustes → Sonido. La cuenta atrás y la preparación siempre suenan como pitidos cortos
sintetizados, y esos mismos pitidos son el respaldo si una grabación no carga: la app nunca
queda muda.

| Estilo (clave) | Menú ajustes     | Archivo                        |
| -------------- | ---------------- | ------------------------------ |
| `horn`         | Bocina           | `public/sounds/horn.mp3`       |
| `shipHorn`     | Bocina de barco  | `public/sounds/shipHorn.mp3`   |
| `boxingBell`   | Campana de boxeo | `public/sounds/boxingBell.mp3` |
| `pig`          | Cerdo            | `public/sounds/pig.mp3`        |
| `scream`       | Grito            | `public/sounds/scream.mp3`     |

Cada estilo usa su única grabación de tres formas (`SAMPLE_PLANS` en
`src/infrastructure/sound-styles.ts`):

- **Empieza el trabajo**: la grabación entera.
- **Empieza un descanso**: solo los primeros 0,7 s, con un fundido para evitar chasquidos.
- **Final**: la grabación entera, dos veces seguidas.

## Cómo añadir o cambiar un sonido

1. Prepara el audio: mono, menos de 3 s, volumen normalizado y fundido al final. Ejemplo con ffmpeg:

   ```bash
   ffmpeg -i original.mp3 -t 2 -ac 1 -ar 32000 \
     -af "loudnorm=I=-17:TP=-3:LRA=7,afade=t=out:st=1.9:d=0.1" -b:a 64k public/sounds/nuevo.mp3
   ```

2. Añade la clave a `SoundStyle` y `SOUND_STYLES` (`src/application/settings.ts`) y las etiquetas
   `sound.<clave>` en `src/i18n/es.ts` y `en.ts`. El archivo debe llamarse `<clave>.mp3`.
3. Un test comprueba que hay exactamente un mp3 por estilo (ni faltan ni sobran).

## Origen y licencias

Las grabaciones las aportó el autor de la app a partir de archivos propios/descargados por él;
se han recortado, pasado a mono y normalizado. **Antes de publicar o monetizar la app, anota aquí
la fuente y la licencia de cada una** (p. ej. Pixabay prohíbe redistribuir el archivo sin
modificar y no menciona expresamente las apps; CC0 no tiene restricciones):

| Archivo          | Fuente (URL) | Autor | Licencia |
| ---------------- | ------------ | ----- | -------- |
| `horn.mp3`       |              |       |          |
| `shipHorn.mp3`   |              |       |          |
| `boxingBell.mp3` |              |       |          |
| `pig.mp3`        |              |       |          |
| `scream.mp3`     |              |       |          |
