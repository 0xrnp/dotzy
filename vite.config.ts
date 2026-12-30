import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { configDefaults, defineConfig } from 'vitest/config'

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
  'b-tree-view/frames',
  'date-picker/dates',
  'duration-field/duration',
  'filter-builder/filter',
  'flame-graph/stacks',
  'hash-ring/hash',
  'heading/text',
  'highlight/highlight',
  'image-crop/area',
  'key-value-field/read',
  'load-balancer-view/balance',
  'look/known-locale',
  'look/theme',
  'markdown/address',
  'markdown/draw',
  'markdown/limits',
  'markdown/markdown',
  'markdown/math',
  'markdown/parse',
  'markdown/pending',
  'markdown/sheet',
  'mdx/mdx',
  'metro-map/read',
  'metro-map/route',
  'rate-limiter-view/limit',
  'recurrence-field/rule',
  'signature-pad/signature',
  'sources/address',
  'theme-picker/saved-theme-script',
  'week-hours/hours',
]

/**
 * The file of one component holds the sheets that it shares with others too, so one of those can
 * come again after the sheet that changes it, when a page takes two such files. So that the order of
 * imports does not decide, a sheet weighs more than those before it, by less than one class:
 * `:not(x)` with a name that no element has adds the weight of that many element names.
 *
 * `sheets` is the order of `styles.css`, and `files` what each file holds.
 */
export function ranksOf(sheets: string[], files: string[][]) {
  const ranks = new Map<string, number>()
  for (const [at, sheet] of sheets.entries()) {
    const earlier = new Set(sheets.slice(0, at))
    const before = files
      .filter((file) => file.includes(sheet))
      .flatMap((file) => file.filter((other) => earlier.has(other)))
    ranks.set(sheet, Math.max(0, ...before.map((other) => (ranks.get(other) ?? 0) + 1)))
  }
  return ranks
}

/** `css` with that much more weight on every selector. Nested rules follow the one around them. */
export function raised(css: string, by: number) {
  if (by === 0) return css
  const bump = `:not(${Array(by).fill('x').join(' ')})`
  const raise = (selector: string) =>
    selector.includes('::') ? selector.replace('::', `${bump}::`) : `${selector}${bump}`
  // The commas inside `:is()` and its like do not part selectors.
  const each = (list: string) =>
    list
      .trim()
      .split(/,(?![^(]*\))/)
      .map((selector) => raise(selector.trim()))
      .join(',\n')

  const text = css.replace(/\/\*[\s\S]*?\*\//g, '')
  let out = ''
  let from = 0
  let inside = 0
  const take = (to: number) => {
    out += text.slice(from, to)
    from = to
  }
  for (const found of text.matchAll(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[{};]/g)) {
    const [token] = found
    if (inside > 0) {
      if (token === '{') inside++
      if (token === '}' && --inside === 0) take(found.index + 1)
    } else if (token === '{') {
      const head = text.slice(from, found.index)
      if (/^\s*@(layer|media|supports|container)/.test(head)) take(found.index + 1)
      else {
        inside = 1
        out += head.trim().startsWith('@') ? `${head}{` : `\n${each(head)} {`
        from = found.index + 1
      }
    } else if (token === '}' || token === ';') take(found.index + 1)
  }
  return out + text.slice(from)
}

/**
 * Beside `styles.css` with everything: `base.css`, and one file for each component with its own
 * styles and those of what it is made of.
 */
function stylesForEach(): Plugin {
  return {
    name: 'dotzy-styles-for-each',
    generateBundle() {
      const sheetsOf = (id: string, seen = new Set<string>()): string[] => {
        if (seen.has(id)) return []
        seen.add(id)
        if (id.endsWith('.css')) return [id]
        return (this.getModuleInfo(id)?.importedIds ?? []).flatMap((next) => sheetsOf(next, seen))
      }
      const ownSheetsOf = (entry: string) =>
        sheetsOf(resolve(src, entry)).filter((sheet) => !isBase(sheet))
      const files = new Map(folders.map((name) => [name, ownSheetsOf(`${name}/index.ts`)]))
      const ranks = ranksOf(ownSheetsOf('index.ts'), [...files.values()])
      const emit = (fileName: string, sheets: string[]) =>
        this.emitFile({
          type: 'asset',
          fileName,
          source: sheets
            .map((id) => raised(readFileSync(id, 'utf8'), ranks.get(id) ?? 0))
            .join('\n'),
        })
      emit('base.css', sheetsOf(resolve(src, 'look/provider.tsx')))
      for (const [name, sheets] of files) if (sheets.length > 0) emit(`css/${name}.css`, sheets)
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
      external: [
        /^react($|\/)/,
        /^react-dom($|\/)/,
        /^@base-ui\//,
        /^@daypicker\//,
        /^(mdast-util|micromark-extension)-/,
        /^prosemirror-/,
        /^uqr$/,
      ],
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
    // The website has a config of its own, which makes the pages that its tests need.
    projects: [
      {
        extends: true,
        test: { name: 'dotzy', exclude: [...configDefaults.exclude, 'www/**'] },
      },
      'www/vite.config.mjs',
    ],
  },
})
