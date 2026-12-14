import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

/** Ruta base de despliegue (en GitHub Pages: /<repositorio>/). */
const base = process.env.BASE_PATH ?? '/';

const APP_NAME = 'BoxTimer';
const THEME_COLOR = '#0b0f14';

/**
 * Content-Security-Policy estricta (OWASP ASVS V3 - seguridad del frontend web). Se inyecta solo en la
 * compilación de producción; el servidor de desarrollo necesita scripts en línea para HMR.
 * Las directivas que una <meta> no admite (frame-ancestors…) van en public/_headers.
 */
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'boxtimer:content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: {
    target: 'es2022',
    // Sin recursos incrustados como data: URI, para poder mantener img-src 'self'.
    assetsInlineLimit: 0,
    sourcemap: false,
  },
  plugins: [
    contentSecurityPolicy(),
    VitePWA({
      // "prompt": nunca recargar a mitad de un entrenamiento; el usuario decide cuándo actualizar.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/icon-192.png', 'icons/apple-touch-icon.png'],
      manifest: {
        id: base,
        name: APP_NAME,
        short_name: APP_NAME,
        description: 'Temporizador de intervalos para CrossFit. Funciona sin conexión.',
        lang: 'es',
        start_url: base,
        scope: base,
        // Pantalla completa: Android oculta la barra de estado y la de gestos al abrir la app instalada.
        display: 'fullscreen',
        orientation: 'any',
        // Blanco, como el fondo del icono: es el color del splash al arrancar la app instalada.
        background_color: '#ffffff',
        theme_color: THEME_COLOR,
        categories: ['health', 'fitness', 'sports'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,mp3}'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
});
