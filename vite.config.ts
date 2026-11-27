import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  // Default subdirectory base is '/pdf-editor/'.
  // In GitHub Actions, VITE_BASE_PATH automatically overrides this with '/<repo-name>/'
  // (e.g. '/Local-PDF-Editor-App-Development/') so GitHub Pages assets & PWA paths match the live URL.
  const env = loadEnv(mode, '.', '');
  const rawBase = env.VITE_BASE_PATH || '/pdf-editor/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.svg',
          'icons/apple-touch-icon.png',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'fonts/JPFont-Regular.ttf',
          'pdfjs/pdf.worker.min.mjs',
        ],
        manifest: {
          id: base,
          name: 'LocalPDF Studio — ローカル完結PDF編集',
          short_name: 'LocalPDF',
          description:
            'PC・iPad両対応。外部サーバーへ一切送信せずブラウザ内で完結するPDF編集PWAアプリ。',
          theme_color: '#0f172a',
          background_color: '#f1f5f9',
          display: 'standalone',
          orientation: 'any',
          lang: 'ja',
          start_url: base,
          scope: base,
          icons: [
            {
              src: `${base}icons/icon-192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}icons/icon-512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,ico,mjs,ttf,bcmap,pfb}'],
          maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [
            /\/sw\.js$/,
            /\/workbox-.*\.js$/,
            /\/manifest\.webmanifest$/,
            /\/pdfjs\//,
            /\/fonts\//,
          ],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    server: {
      host: true,
      port: 5173,
    },
    preview: {
      host: true,
      port: 4173,
    },
    optimizeDeps: {
      esbuildOptions: {
        target: 'es2022',
      },
    },
    build: {
      target: 'es2022',
      rollupOptions: {
        output: {
          manualChunks: {
            'react-vendor': ['react', 'react-dom'],
            pdfjs: ['pdfjs-dist'],
            pdflib: ['pdf-lib', '@pdf-lib/fontkit'],
          },
        },
      },
    },
  };
});
