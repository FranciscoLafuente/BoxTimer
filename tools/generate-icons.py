#!/usr/bin/env python3
"""Regenera los iconos de la PWA a partir de tools/icon-source.png (ilustración recortada, con
transparencia). Requiere Pillow. Los PNG resultantes se versionan.

  icon-192/512.png        -> propósito "any" (icono del cajón de aplicaciones y splash)
  icon-maskable-512.png   -> adaptable: la ilustración queda dentro de la zona segura (círculo del 80 %)
  apple-touch-icon.png    -> iOS (180 px)
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "tools" / "icon-source.png"
OUT = ROOT / "public" / "icons"
BACKGROUND = (255, 255, 255, 255)


def render(size: int, art_height: float) -> Image.Image:
    """Lienzo cuadrado con fondo a sangre y la ilustración centrada con ese alto relativo."""
    art = Image.open(SOURCE).convert("RGBA")
    height = round(size * art_height)
    width = round(art.width * height / art.height)
    art = art.resize((width, height), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), BACKGROUND)
    canvas.alpha_composite(art, ((size - width) // 2, (size - height) // 2))
    return canvas.convert("RGB")


render(192, 0.80).save(OUT / "icon-192.png", optimize=True)
render(512, 0.80).save(OUT / "icon-512.png", optimize=True)
render(512, 0.62).save(OUT / "icon-maskable-512.png", optimize=True)
render(180, 0.80).save(OUT / "apple-touch-icon.png", optimize=True)
print("Iconos generados en public/icons/")
