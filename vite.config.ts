import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const src = resolve(import.meta.dirname, 'src')
const folders = readdirSync(src, { withFileTypes: true })
  .filter(({ name }) => existsSync(resolve(src, name, 'index.ts')))
  .map(({ name }) => name)
/** Themes and tokens. Everything needs them, so they are a file of their own. */
const isBase = (id: string) => dirname(id) === resolve(src, 'look')

/**
 * Files that a page may read while it renders on a server, where everything from a file marked with
 * `'use client'` is only a reference. They hold no state, and lead to files that do.
 */
export const ON_A_SERVER = [
  'avatar/initials',
  'heading/text',
  'highlight/highlight',
  'look/theme',
  'mdx/mdx',
  'theme-picker/saved-theme-script',
]

/**
 * Beside `styles.css` with everything: `base.css`, and one file for each component with its own
 * styles and those of what it is made of.
 */
function stylesForEach(): Plugin {
  return {
    name: 'dotwork-styles-for-each',
    generateBundle() {
      const sheetsOf = (id: string, seen = new Set<string>()): string[] => {
        if (seen.has(id)) return []
        seen.add(id)
        if (id.endsWith('.css')) return [id]
        return (this.getModuleInfo(id)?.importedIds ?? []).flatMap((next) => sheetsOf(next, seen))
      }
      const emit = (fileName: string, sheets: string[]) =>
        this.emitFile({
          type: 'asset',
          fileName,
          source: sheets.map((id) => readFileSync(id, 'utf8')).join('\n'),
        })
      emit('base.css', sheetsOf(resolve(src, 'look/provider.tsx')))
      for (const name of folders) {
        const sheets = sheetsOf(resolve(src, name, 'index.ts')).filter((sheet) => !isBase(sheet))
        if (sheets.length > 0) emit(`css/${name}.css`, sheets)
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), stylesForEach()],
  build: {
    lib: {
      entry: {
        index: 'src/index.ts',
        ...Object.fromEntries(folders.map((name) => [`${name}/index`, `src/${name}/index.ts`])),
      },
      formats: ['es'],
      cssFileName: 'styles',
    },
    rolldownOptions: {
      external: [/^react($|\/)/, /^react-dom($|\/)/, /^@base-ui\//, /^@daypicker\//],
      // One file for each of ours, so that an app leaves out what it does not use.
      output: {
        banner: ({ fileName }) => {
          const name = fileName.replace(/\.js$/, '')
          return name.endsWith('index') || ON_A_SERVER.includes(name) ? '' : "'use client'"
        },
        preserveModules: true,
        preserveModulesRoot: 'src',
      },
    },
    minify: false,
  },
  test: {
    environment: 'happy-dom',
    setupFiles: ['src/test/setup.ts'],
    css: false,
    pool: 'vmThreads',
  },
})
