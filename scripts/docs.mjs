// Runs at the end of `pnpm build`. Writes a page of Markdown for each component into the package,
// from its types and its demo, and `llms.txt` that leads there. With `--check` it writes nothing and
// fails when a prop has no explanation.
import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { groupOf } from '../site/groups.ts'
import { readApi, WORDS } from './api.mjs'

const root = resolve(import.meta.dirname, '..')
const out = join(root, 'dist/docs')

const cell = (text) => text.replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ')
const code = (text) => (text ? `\`${cell(text).replaceAll('`', "'")}\`` : '')
const fence = (text, language = 'tsx') => `\`\`\`${language}\n${text.trim()}\n\`\`\`\n`

function propsOf({ name, about, props, element }) {
  const words = props.filter((prop) => prop.about === WORDS && prop.default)
  const others = props.filter((prop) => !words.includes(prop))
  const parts = [`## ${name}\n`]
  if (about) parts.push(`${about}\n`)
  if (others.length > 0)
    parts.push(
      [
        '| Prop | Type | Default | |',
        '| --- | --- | --- | --- |',
        ...others.map(
          (prop) =>
            `| \`${prop.name}\`${prop.required ? ' (required)' : ''} | ${code(prop.type)} | ${code(prop.default)} | ${cell(prop.about)} |`,
        ),
        '',
      ].join('\n'),
    )
  if (words.length > 0)
    parts.push(
      `Its words, for another language: ${words.map((prop) => `\`${prop.name}\` (${code(prop.default)})`).join(', ')}.\n`,
    )
  if (element) parts.push(`Every other prop goes to its \`${element}\`.\n`)
  return parts.join('\n')
}

function pageOf({ demo, components, functions, types }) {
  const extra = types.filter(
    ({ name }) => !components.some((component) => name === `${component.name}Props`),
  )
  return [
    `# ${demo.title}\n`,
    `${demo.note}\n`,
    fence(demo.code),
    ...components.map(propsOf),
    ...functions.map(({ name, about, type }) =>
      [`## ${name}\n`, about && `${about}\n`, fence(`${name}: ${type}`, 'ts')]
        .filter(Boolean)
        .join('\n'),
    ),
    extra.length > 0 &&
      `## Types\n\n${fence(extra.map(({ about, text }) => (about ? `/** ${about} */\n${text}` : text)).join('\n\n'), 'ts')}`,
    `## Example\n\n${fence(demo.example)}`,
  ]
    .filter(Boolean)
    .join('\n')
}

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

const groups = Map.groupBy(pages, ({ demo }) => groupOf(demo.order))
const start = readFileSync(join(root, 'docs/start.md'), 'utf8').trim()
writeFileSync(
  join(root, 'dist/llms.txt'),
  [
    start,
    '',
    '# Guides',
    '',
    ...guides.map(({ file, title, note }) => `- [${title}](docs/guides/${file}): ${note}`),
    '',
    '# Components',
    '',
    'Each has a page with its props, types and a whole example.',
    ...[...groups].flatMap(([group, found]) => [
      '',
      `## ${group}`,
      '',
      ...found.map(({ folder, demo }) => `- [${demo.title}](docs/${folder}.md): ${demo.note}`),
    ]),
    '',
  ].join('\n'),
)
console.log(`${pages.length} pages of docs and ${guides.length} guides`)
