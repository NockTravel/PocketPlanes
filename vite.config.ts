import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// One self-contained index.html, so the build runs offline and uploads as a single file.
export default defineConfig({ base: './', plugins: [viteSingleFile({ removeViteModuleLoader: true })], build: { target: 'es2022', cssMinify: false, // the minifier writes an invalid font shorthand for font-stretch
   assetsInlineLimit: 1e8, chunkSizeWarningLimit: 4000 } });
