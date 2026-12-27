// `pnpm build:www`: the whole website as files in `www/dist`, for any host that serves
// `/components/button` from `components/button.html`, as Cloudflare Pages does.
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'
import { registry } from '../scripts/registry.mjs'
import { ADDRESS, readComponents, readFiles, readGuides } from './docs.mjs'
import { LISTED } from './listed.ts'

const root = resolve(import.meta.dirname, '..')
const out = join(root, 'www/dist')
const server = join(root, 'www/.server')
const configFile = join(root, 'www/vite.config.mjs')

await build({ configFile, logLevel: 'warn' })
await build({
  configFile,
  logLevel: 'warn',
  build: { ssr: 'render.tsx', outDir: server, manifest: false },
})

const manifest = JSON.parse(readFileSync(join(out, '.vite/manifest.json'), 'utf8'))
const template = readFileSync(join(out, 'index.html'), 'utf8')
const { paths, render } = await import(pathToFileURL(join(server, 'render.js')).href)

/** A chunk with everything that it imports at once. */
function needs(key, seen = new Set()) {
  if (seen.has(key)) return seen
  seen.add(key)
  for (const next of manifest[key].imports ?? []) needs(next, seen)
  return seen
}
const chunks = Object.entries(manifest)
const keyOf = (end) => chunks.find(([key, { src }]) => (src ?? key).endsWith(end))?.[0]
const components = readComponents()
const guides = readGuides()

/** The parts that `open` in `router.tsx` loads for an address. */
function partsOf(path) {
  const [, kind, slug] = path.split('/')
  if (path === '/') return ['home.tsx']
  if (path === '/404') return ['src/not-found/index.ts']
  if (!slug) return ['overview.tsx']
  if (kind === 'guides') return ['guide-page.tsx', `dotzy/guide/${slug}`]
  const { folder } = components.find((page) => page.slug === slug)
  const demo = slug === 'dotzy' ? 'provider.demo.tsx' : `/${folder}/${folder}.demo.tsx`
  return ['component-page.tsx', demo, `dotzy/component/${slug}`]
}

const already = needs('index.html')
const safe = (text) =>
  text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

function headOf(path, { title, note }) {
  const keys = new Set()
  for (const part of partsOf(path)) {
    const key = keyOf(part)
    if (!key) throw new Error(`${path}: nothing was built for ${part}`)
    for (const one of needs(key)) if (!already.has(one)) keys.add(one)
  }
  const found = [...keys].map((key) => manifest[key])
  const styles = new Set(found.flatMap(({ css = [] }) => css))
  const isPage = path !== '/404'
  return [
    `<meta name="description" content="${safe(note)}" />`,
    `<meta property="og:title" content="${safe(title)}" />`,
    `<meta property="og:description" content="${safe(note)}" />`,
    `<meta property="og:image" content="${ADDRESS}/og.png" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta property="og:image:alt" content="Dotzy: React components drawn with dots" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    isPage && `<link rel="canonical" href="${ADDRESS}${path}" />`,
    /^\/\w+\/./.test(path) && `<link rel="alternate" type="text/markdown" href="${path}.md" />`,
    !(isPage && LISTED) && '<meta name="robots" content="noindex" />',
    ...[...styles].map((file) => `<link rel="stylesheet" href="/${file}" />`),
    ...found.map(({ file }) => `<link rel="modulepreload" crossorigin href="/${file}" />`),
  ]
    .filter(Boolean)
    .join('\n    ')
}

function write(path, text) {
  const file = join(out, path)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, text)
}

for (const path of paths) {
  const page = await render(path)
  // Functions, because `$` means something in a text to put in.
  const html = template
    .replace(/<title>.*<\/title>/, () => `<title>${safe(page.title)}</title>`)
    .replace('<!--head-->', () => headOf(path, page))
    .replace('<!--page-->', () => page.html)
  write(path === '/' ? 'index.html' : `${path}.html`, html)
}
for (const [path, text] of readFiles(components, guides)) write(path, text)
rmSync(server, { recursive: true })
rmSync(join(out, '.vite'), { recursive: true })

// The files behind `npx shadcn add`. Every page offers a command for its own.
const items = new Map(registry(`${ADDRESS}/r`))
const missing = ['registry', ...components.map(({ folder }) => folder)].filter(
  (name) => !items.has(`${name}.json`),
)
if (missing.length > 0) throw new Error(`No file to install from: ${missing.join(', ')}`)
for (const [name, item] of items) write(`r/${name}`, JSON.stringify(item))
// Also for the files that are no pages, such as `llms.txt`.
if (!LISTED) appendFileSync(join(out, '_headers'), '/*\n  X-Robots-Tag: noindex\n')
console.log(`${paths.length} pages in ${out}`)
process.exit()
