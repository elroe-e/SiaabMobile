// Builds the test copy of the shop: static files in dist-preview/, with no server and no database behind them.
import { URL, fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { build } from 'vite'

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url))

await build({
  configFile: false,
  root: at('src/preview'),
  base: './',
  plugins: [react(), {
    // The category pictures belong to the real site; the test copy ships the same files beside its page.
    name: 'category-pictures',
    async generateBundle() {
      const { readdir, readFile } = await import('node:fs/promises')
      for (const name of await readdir(at('public/shop'))) this.emitFile({ type: 'asset', fileName: `shop/${name}`, source: await readFile(at(`public/shop/${name}`)) })
    },
  }],
  css: { postcss: at('.') },
  define: { 'process.env.NEXT_PUBLIC_SHOP_IMAGES': JSON.stringify('./shop/') },
  resolve: { alias: { 'next/link': at('src/preview/link.tsx'), 'next/navigation': at('src/preview/navigation.ts') } },
  build: { outDir: at('dist-preview'), emptyOutDir: true, assetsInlineLimit: 0, rollupOptions: { output: { entryFileNames: 'app.js', chunkFileNames: '[name].js', assetFileNames: '[name][extname]' } } },
})
