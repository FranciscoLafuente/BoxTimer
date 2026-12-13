#!/usr/bin/env bash
# Regenera los iconos PNG de la PWA. Requiere `rsvg-convert` (paquete librsvg2-bin).
# Los PNG resultantes se versionan.
#   icon.svg           -> icon-192/512.png (purpose "any") y apple-touch-icon.png
#   icon-maskable.svg  -> icon-maskable-512.png (glifo dentro de la zona segura de los adaptables)
set -euo pipefail
cd "$(dirname "$0")/.."

render() { rsvg-convert --width "$2" --height "$2" "public/icons/$1" --output "public/icons/$3"; }

render icon.svg 192 icon-192.png
render icon.svg 512 icon-512.png
render icon.svg 180 apple-touch-icon.png
render icon-maskable.svg 512 icon-maskable-512.png
echo "Iconos generados en public/icons/"
