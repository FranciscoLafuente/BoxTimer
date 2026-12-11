#!/usr/bin/env bash
# Regenera los iconos PNG de la PWA a partir de public/icons/icon.svg.
# Requiere `rsvg-convert` (paquete librsvg2-bin). Los PNG resultantes se versionan.
set -euo pipefail
cd "$(dirname "$0")/.."

SOURCE="public/icons/icon.svg"
for size in 180 192 512; do
  rsvg-convert --width "$size" --height "$size" "$SOURCE" --output "public/icons/icon-${size}.png"
done
cp public/icons/icon-180.png public/icons/apple-touch-icon.png
rm public/icons/icon-180.png
echo "Iconos generados en public/icons/"
