// Runs at the end of `pnpm build`. Writes a page of Markdown for each component into the package,
// from its types and its demo, and `llms.txt` that leads there. With `--check` it writes nothing and
// fails when a prop has no explanation.
import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { readApi } from './api.mjs'
import { llmsOf, pageOf } from './page.mjs'

const root = resolve(import.meta.dirname, '..')
const out = join(root, 'dist/docs')

const api = readApi()
const silent = api.flatMap(({ folder, components }) =>
  components.flatMap(({ name, props }) =>
    props.filter(({ about }) => !about).map((prop) => `src/${folder}: ${name} ${prop.name}`),
  ),
)
if (silent.length > 0) {
  console.error(`Say in a comment above the prop what it does:\n${silent.join('\n')}`)
  process.exit(1)
}
const shared = new Set(
  api.flatMap(({ components, functions, types }) =>
    [...components, ...functions, ...types].map(({ name }) => name),
  ),
)
const secret = api.flatMap(({ folder, demo }) =>
  (demo?.uses ?? []).filter((name) => !shared.has(name)).map((name) => `src/${folder}: ${name}`),
)
if (secret.length > 0) {
  console.error(
    `A demo is also the example in the docs, and a page cannot import this:\n${secret.join('\n')}`,
  )
  process.exit(1)
}
if (process.argv.includes('--check')) process.exit()

const pages = api.filter(({ demo }) => demo)
mkdirSync(out, { recursive: true })
for (const page of pages) writeFileSync(join(out, `${page.folder}.md`), pageOf(page))

mkdirSync(join(out, 'guides'), { recursive: true })
const guides = globSync('docs/guides/*.md', { cwd: root })
  .map((path) => {
    const text = readFileSync(join(root, path), 'utf8')
    const field = (name) => new RegExp(`^${name}: (.+)$`, 'm').exec(text)[1]
    const file = basename(path)
    writeFileSync(join(out, 'guides', file), text)
    return {
      file,
      title: field('title'),
      note: field('description'),
      order: Number(field('order')),
    }
  })
  .sort((a, b) => a.order - b.order)

const start = readFileSync(join(root, 'docs/start.md'), 'utf8')
writeFileSync(
  join(root, 'dist/llms.txt'),
  llmsOf(
    start,
    guides.map((guide) => ({ ...guide, link: `docs/guides/${guide.file}` })),
    pages.map((page) => ({ ...page, link: `docs/${page.folder}.md` })),
  ),
)
console.log(`${pages.length} pages of docs and ${guides.length} guides`)
