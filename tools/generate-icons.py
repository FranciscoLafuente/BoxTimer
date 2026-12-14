#!/usr/bin/env python3
"""Regenera los iconos de la PWA a partir de tools/icon-source.png (ilustración recortada, con
transparencia). Requiere Pillow. Los PNG resultantes se versionan.

  icon-192/512.png        -> propósito "any", fondo transparente y la ilustración lo más grande
                             posible sin tocar los bordes (cajón de aplicaciones y splash)
  apple-touch-icon.png    -> iOS (180 px); iOS pinta de negro la transparencia
"""
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "tools" / "icon-source.png"
OUT = ROOT / "public" / "icons"


def render(size: int, art_height: float) -> Image.Image:
    """Lienzo cuadrado transparente con la ilustración centrada con ese alto relativo."""
    art = Image.open(SOURCE).convert("RGBA")
    height = round(size * art_height)
    width = round(art.width * height / art.height)
    art = art.resize((width, height), Image.LANCZOS)
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    canvas.alpha_composite(art, ((size - width) // 2, (size - height) // 2))
    return canvas


render(192, 0.96).save(OUT / "icon-192.png", optimize=True)
render(512, 0.96).save(OUT / "icon-512.png", optimize=True)
render(180, 0.90).save(OUT / "apple-touch-icon.png", optimize=True)
print("Iconos generados en public/icons/")
