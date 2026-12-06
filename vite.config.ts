import tailwind from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => mode === 'vercel' ? {
  plugins: [tailwind()],
} : {
  base: './',
  plugins: [tailwind(), {
    name: 'file-compatible-storefront',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        // A bundled classic script and stylesheet can load from file:// without a CORS request.
        return html
          .replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/g, '<script defer src="$1"></script>')
          .replace(/(<link rel="stylesheet") crossorigin/g, '$1');
      },
    },
  }],
  build: {
    modulePreload: false,
    // The Explorer-compatible classic bundle includes the Three.js renderer.
    chunkSizeWarningLimit: 1300,
    rolldownOptions: {
      output: { format: 'iife', codeSplitting: false },
      onwarn(warning, report) {
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE' && /use client/.test(warning.message)) return;
        // These feature imports are bundled, so their preload helpers have no module paths to resolve.
        if (warning.code === 'EMPTY_IMPORT_META' && /motion-async\/loaders\.mjs|vite\/preload-helper\.js|cake3d\/Cake3D\.tsx|preloader\/startup\.ts/.test(warning.id ?? '')) return;
        report(warning);
      },
    },
  },
});
