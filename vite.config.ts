import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rawAppMode = (
    process.env.APP_MODE ??
    env.APP_MODE ??
    process.env.VITE_APP_MODE ??
    env.VITE_APP_MODE ??
    ''
  )
    .trim()
    .toLowerCase();

  return {
    define: {
      'import.meta.env.APP_MODE': JSON.stringify(rawAppMode),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'app-mode-pwa-manifest-html',
        transformIndexHtml(html: string): string {
          if (rawAppMode === 'admin') {
            return html
              .replace('href="/manifest.json"', 'href="/manifest-admin.json"')
              .replace(
                '<meta name="apple-mobile-web-app-title" content="Glamour" />',
                '<meta name="apple-mobile-web-app-title" content="GG Admin" />'
              )
              .replace(
                '<title>Glamour Galleria - Online Shopping</title>',
                '<title>GG Admin Panel - Glamour Galleria</title>'
              );
          }
          if (rawAppMode === 'message' || rawAppMode === 'gg-message') {
            return html
              .replace('href="/manifest.json"', 'href="/manifest-message.json"')
              .replace('href="/apple-touch-icon.png"', 'href="/gg-message-apple-touch-icon.png"')
              .replace('href="/pwa-192x192.png"', 'href="/gg-message-192x192.png"')
              .replace('<meta name="theme-color" content="#7E22CE" />', '<meta name="theme-color" content="#0F4C5C" />')
              .replace(
                '<meta name="apple-mobile-web-app-title" content="Glamour" />',
                '<meta name="apple-mobile-web-app-title" content="GG MESSAGE" />'
              )
              .replace(
                '<title>Glamour Galleria - Online Shopping</title>',
                '<title>GG MESSAGE - Glamour Galleria</title>'
              );
          }
          return html;
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
