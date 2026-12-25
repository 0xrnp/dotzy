import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { savedThemeScript } from '../src/theme-picker/saved-theme-script.ts'
import { docs } from './docs.mjs'

/** Around the page, where a browser shows what is behind it, the theme is the visitor's as well. */
const themed = {
  name: 'dotwork-themed',
  transformIndexHtml: () => [
    { tag: 'script', children: savedThemeScript(), injectTo: 'head-prepend' },
  ],
}

export default defineConfig({
  root: import.meta.dirname,
  plugins: [docs(), themed, react()],
  server: { fs: { allow: [resolve(import.meta.dirname, '..')] } },
  test: {
    name: 'www',
    environment: 'happy-dom',
    setupFiles: ['../src/test/setup.ts'],
    css: false,
    pool: 'vmThreads',
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    manifest: true,
    rolldownOptions: {
      output: {
        // Without these a page would ask for a hundred small files.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules\/(\.pnpm\/)?(react|react-dom|scheduler)[@/]/ },
            { name: 'shared', test: /node_modules|\/src\//, minShareCount: 12 },
            { name: 'often', test: /node_modules|\/src\//, minShareCount: 4 },
          ],
        },
      },
    },
  },
})
