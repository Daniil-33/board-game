import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import VueI18nPlugin from '@intlify/unplugin-vue-i18n/vite';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Where the dev server forwards `/api`, `/ws` and `/mock` (the mock server by default). */
const backend = process.env.GAME_BACKEND ?? 'http://127.0.0.1:8787';
let buildOutDir = resolve('dist');

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    VueI18nPlugin({
      include: [
        fileURLToPath(new URL('./src/shared/i18n/locales/**', import.meta.url)),
        fileURLToPath(new URL('./src/widgets/special-cells/locales/**', import.meta.url)),
        fileURLToPath(new URL('./src/widgets/debug-panel/locales/**', import.meta.url)),
        fileURLToPath(new URL('./src/pages/lobby/debug-room-locales/**', import.meta.url)),
        fileURLToPath(new URL('./src/entities/event/locales/**', import.meta.url)),
      ],
      compositionOnly: true,
      fullInstall: false,
      dropMessageCompiler: true,
    }),
    {
      name: 'exclude-development-design-system',
      apply: 'build',
      generateBundle(_options, bundle) {
        for (const output of Object.values(bundle)) {
          if (output.type === 'chunk' && Object.keys(output.modules).some(id => id.includes('/app/DesignSystem.vue'))) {
            this.error('The development design system must not ship in production.');
          }
        }
      },
    },
    {
      name: 'add-game-screen-manifest-source',
      apply: 'build',
      configResolved(config) {
        buildOutDir = config.build.outDir;
      },
      closeBundle() {
        // Rollup drops the facade path for this lazy barrel, so restore its stable source for bundle checks.
        const manifestPath = resolve(buildOutDir, '.vite/manifest.json');
        const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, {
          src?: string;
          name?: string;
          dynamicImports?: string[];
        }>;
        const gameEntry = manifest['index.html']?.dynamicImports?.find(key => manifest[key]?.name === 'index');
        if (gameEntry === undefined) throw new Error('Missing lazy game screen entry in Vite manifest');
        manifest[gameEntry]!.src = 'src/pages/game/index.ts';
        writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
      },
    },
  ],
  define: { __VUE_I18N_FULL_INSTALL__: false, __VUE_I18N_LEGACY_API__: false },
  build: {
    manifest: true,
    minify: 'terser',
    assetsInlineLimit: (filePath) =>
      /\/catalog\/logos\/(?:brand|geometric)\//.test(filePath.replaceAll('\\', '/')) ? false : undefined,
    rollupOptions: {
      input: {
        app: fileURLToPath(new URL('./index.html', import.meta.url)),
      },
      preserveEntrySignatures: 'exports-only',
      plugins: [{
        name: 'check-external-logo-assets',
        generateBundle(_, bundle) {
          for (const output of Object.values(bundle)) {
            if (output.type === 'chunk' && output.code.includes('data:image/svg')) {
              this.error(`Inline SVG in ${output.fileName}. Catalog logos must be emitted as separate assets.`);
            }
          }
        },
      }],
    },
  },
  server: {
    proxy: {
      '/api': { target: backend, changeOrigin: true },
      '/mock': { target: backend, changeOrigin: true },
      '/ws': { target: backend, ws: true, changeOrigin: true },
    },
  },
});
