// Writes a registry for the shadcn CLI from `src/`, so that one component can be copied into a page
// instead of installing the package. One item for each folder of `src`, and `registry.json`.
//
//   node scripts/registry.mjs [--url https://dots.0xrnp.in/r] [--out dist/r]
//
// Items are copied to `components/dotwork/<folder>/`, the same tree as `src/`, so that the relative
// imports between folders keep working. What an item needs is read from its imports.
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { parseSync } from 'vite'
import { ON_A_SERVER } from '../vite.config.ts'

const root = resolve(import.meta.dirname, '..')
const src = join(root, 'src')

export const TARGET = '@components/dotwork'
export const HOME = 'https://dots.0xrnp.in'

/** Folders that others are built from, so that have no demo to take their words from. */
const PARTS = {
  engine: ['Engine', 'Draws wires and dots. No React.'],
  look: ['Look', 'The provider, the themes and the tokens that everything is drawn with.'],
}

const START = `Put <Dotwork> from components/dotwork/look/provider around the page, once: it gives the theme, and popups and messages need it.
The look uses the font Recursive. Load it, or set --dw-font to a font of your own.
With Tailwind 4, write \`@layer theme, base, dotwork, components, utilities;\` above \`@import "tailwindcss";\`, or Tailwind's reset takes the outlines away.
Import that CSS file first, above any import of Dotwork or its components: the line does nothing if their styles load before it.`

/** Everything a file takes from elsewhere, as written. */
export function importsOf(file, text) {
  if (file.endsWith('.css'))
    return [
      ...text.matchAll(/@import\s+(?:url\()?\s*['"]([^'"]+)['"]|url\(\s*['"]?(\.[^'")]+)/g),
    ].map((found) => found[1] ?? found[2])
  const { module, errors } = parseSync(file, text)
  if (errors.length > 0) throw new Error(`${file}: ${errors[0].message}`)
  return [
    ...module.staticImports.map((found) => found.moduleRequest.value),
    ...module.staticExports.flatMap(({ entries }) =>
      entries.flatMap((entry) => entry.moduleRequest?.value ?? []),
    ),
    ...module.dynamicImports.map(({ moduleRequest }) => {
      const written = text.slice(moduleRequest.start, moduleRequest.end)
      const literal = /^(['"])([^'"]+)\1$/.exec(written)?.[2]
      if (!literal) throw new Error(`${file}: cannot tell what import(${written}) needs`)
      return literal
    }),
  ]
}

export const packageOf = (spec) => spec.split('/', spec.startsWith('@') ? 2 : 1).join('/')

/** A relative import as a file below `src`. */
function fileOf(from, spec) {
  const base = join(src, dirname(from), spec)
  const found = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts')].find(
    (path) => existsSync(path) && statSync(path).isFile(),
  )
  if (!found) throw new Error(`src/${from}: cannot find ${spec}`)
  return relative(src, found)
}

let known
/** Every file that a page can reach: no tests, no demos, nothing that only they use. */
function sources() {
  if (known) return known
  const found = new Map()
  const visit = (file) => {
    if (found.has(file)) return
    const text = readFileSync(join(src, file), 'utf8')
    const imports = importsOf(file, text).map((spec) =>
      spec.startsWith('.') ? { file: fileOf(file, spec) } : { spec },
    )
    found.set(file, { text, imports })
    for (const next of imports) if (next.file) visit(next.file)
  }
  visit('index.ts')
  for (const name of readdirSync(src))
    if (existsSync(join(src, name, 'index.ts'))) visit(`${name}/index.ts`)
  found.delete('index.ts')
  known = found
  return found
}

/** `title` and `note` of a folder's demo. A folder without one is a part of other components. */
function wordsOf(folder) {
  if (PARTS[folder]) return PARTS[folder]
  const file = join(src, folder, `${folder}.demo.tsx`)
  if (!existsSync(file)) {
    const title = folder.replace(/(^|-)(\w)/g, (_, __, letter) => letter.toUpperCase())
    return [title, 'A part that other components are built from.']
  }
  const text = readFileSync(file, 'utf8')
  const demo = parseSync(file, text).program.body.find(
    ({ type }) => type === 'ExportDefaultDeclaration',
  )?.declaration
  const fields = (demo?.expression ?? demo)?.properties ?? []
  return ['title', 'note'].map((name) => {
    const value = fields.find((field) => field.key?.name === name)?.value?.value
    if (typeof value !== 'string') throw new Error(`src/${folder}: the demo has no ${name}`)
    return value
  })
}

/**
 * The package marks files so for Next.js as it is built. A copy has to say it itself. The semicolon
 * keeps the line: without it, shadcn (4.24) removes it from every other file in projects without
 * server components, and then asks on the next `add` whether to overwrite files nobody changed.
 */
function written(file, text) {
  if (file.endsWith('.css') || file.endsWith('index.ts')) return text
  return ON_A_SERVER.includes(file.replace(/\.tsx?$/, '')) ? text : `'use client';\n\n${text}`
}

/** The index and every item, by file name. */
export function registry(url = `${HOME}/r`) {
  const { dependencies: versions } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const folders = Map.groupBy(
    [...sources()].sort(([a], [b]) => a.localeCompare(b)),
    ([file]) => file.split('/')[0],
  )
  const items = [...folders].map(([name, files]) => {
    const packages = new Set()
    // The tokens and themes. A component without an import of them still draws with them.
    const others = new Set(name === 'engine' || name === 'look' ? [] : ['look'])
    for (const [file, { imports }] of files)
      for (const { file: next, spec } of imports) {
        if (next) {
          const folder = next.split('/')[0]
          if (folder !== name) others.add(folder)
          continue
        }
        const used = packageOf(spec)
        if (used === 'react' || used === 'react-dom') continue
        if (!versions[used]) throw new Error(`src/${file}: ${used} is not in "dependencies"`)
        packages.add(used)
      }
    const [title, description] = wordsOf(name)
    return {
      $schema: 'https://ui.shadcn.com/schema/registry-item.json',
      name,
      type: name === 'engine' || name === 'look' ? 'registry:lib' : 'registry:ui',
      title,
      description,
      // A range, so that `add` leaves a newer version of the user's where it is.
      dependencies: [...packages]
        .sort()
        .map((used) => `${used}@^${versions[used].replace('^', '')}`),
      registryDependencies: [...others].sort().map((other) => `${url}/${other}.json`),
      ...(name === 'look' && { docs: START }),
      files: files.map(([file, { text }]) => ({
        path: `src/${file}`,
        type: file.endsWith('.css') ? 'registry:file' : 'registry:component',
        target: `${TARGET}/${file}`,
        content: written(file, text),
      })),
    }
  })
  const index = {
    $schema: 'https://ui.shadcn.com/schema/registry.json',
    name: 'dotwork',
    homepage: HOME,
    items: items.map(({ $schema, files, ...item }) => ({
      ...item,
      files: files.map(({ content, ...file }) => file),
    })),
  }
  return new Map([['registry.json', index], ...items.map((item) => [`${item.name}.json`, item])])
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { values } = parseArgs({
    options: {
      url: { type: 'string', default: `${HOME}/r` },
      out: { type: 'string', default: join(root, 'dist/r') },
    },
  })
  const out = resolve(values.out)
  const files = registry(values.url.replace(/\/$/, ''))
  // Only our own files are removed, so that `--out` can be a folder with other things in it.
  const before = join(out, 'registry.json')
  if (existsSync(before))
    for (const { name } of JSON.parse(readFileSync(before, 'utf8')).items)
      rmSync(join(out, `${name}.json`), { force: true })
  mkdirSync(out, { recursive: true })
  for (const [name, json] of files)
    writeFileSync(join(out, name), `${JSON.stringify(json, null, 2)}\n`)
  console.log(`${files.size - 1} items in ${out}`)
}
