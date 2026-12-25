import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { docs } from './docs.mjs'

export default defineConfig({
  root: import.meta.dirname,
  plugins: [docs(), react()],
  server: { fs: { allow: [resolve(import.meta.dirname, '..')] } },
  build: { outDir: 'dist', emptyOutDir: true, manifest: true },
})
