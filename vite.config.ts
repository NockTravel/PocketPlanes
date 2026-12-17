import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// Source lives in app/. The build writes one self-contained index.html at the repo root, which is what GitHub Pages serves.
export default defineConfig({
  root: 'app', base: './', plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  // cssMinify off: the minifier writes an invalid font shorthand for font-stretch
  build: { outDir: '..', emptyOutDir: false, target: 'es2022', cssMinify: false, assetsInlineLimit: 1e8, chunkSizeWarningLimit: 4000 },
});
