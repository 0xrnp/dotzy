// Everything the website knows about the library, read when it is built: a page for each component
// from its types and its demo, and a page for each guide. New ones appear by themselves.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, extname, join, resolve } from 'node:path'
import { compile } from '@mdx-js/mdx'
import remarkGfm from 'remark-gfm'
import { readApi } from '../scripts/api.mjs'
import { llmsOf, pageOf } from '../scripts/page.mjs'
import { groupOf } from '../site/groups.ts'
import { OTHER_NAMES } from './names.mjs'
import { NOT_YET, RELEASED } from './released.ts'

export const ADDRESS = 'https://dotzy.0xrnp.in'
const root = resolve(import.meta.dirname, '..')

/** The provider draws nothing by itself, so its example is written here and not in `src`. */
const PROVIDER = {
  title: 'Dotzy',
  order: 130,
  note: 'Goes around the page, once. It gives everything in it the colours, light or dark, and the amount of movement.',
  code: '<Dotzy theme="ink" mode="system" motion="lively">…</Dotzy>',
  example: readFileSync(join(root, 'www/provider.demo.tsx'), 'utf8')
    .split('\nexport default')[0]
    .replace(/^import .* from '\.\.\/site\/demo'\n/m, '')
    .replace("'../src'", "'@0xrnp/dotzy'"),
  uses: [],
}

/** Folders with a page, in the order of the demo site. */
export function readComponents() {
  const pages = readApi().flatMap((page) => {
    if (page.demo) return [{ ...page, slug: page.folder }]
    return page.folder === 'look' ? [{ ...page, slug: 'dotzy', demo: PROVIDER }] : []
  })
  const places = [...new Set(pages.map(({ demo }) => groupOf(demo.order)))]
  const place = ({ demo }) => places.indexOf(groupOf(demo.order))
  // The provider comes before the component that chooses for it.
  return pages.sort(
    (a, b) =>
      place(a) - place(b) ||
      a.demo.order - b.demo.order ||
      Number(b.slug === 'dotzy') - Number(a.slug === 'dotzy'),
  )
}

/** `rule`, `rule-2`, `rule-3`, for words that come again. */
function namer() {
  const taken = new Set()
  return (text) => {
    const base = slugOf(text)
    let id = base
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`
    taken.add(id)
    return id
  }
}

const slugOf = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')

/**
 * The versions in the text of `CHANGELOG.md`, the newest first, each with the components that came
 * with it: those that are linked under its heading "New components".
 */
export function versionsOf(text) {
  return text
    .split(/^## /m)
    .slice(1)
    .map((part) => {
      const [, version, date] = /^(\S+)(?: \((\S+)\))?/.exec(part)
      const [, added = ''] =
        /^### New components\n([\s\S]*?)(?=^###? |(?![\s\S]))/m.exec(part) ?? []
      return {
        version,
        date,
        added: [...added.matchAll(/\/components\/([\w-]+)/g)].map((m) => m[1]),
      }
    })
}
const changelog = () => readFileSync(join(root, 'CHANGELOG.md'), 'utf8')
export const readVersions = () => versionsOf(changelog())

/** The version that a component came with. What none names was there from the start. */
export const sinceOf = (versions, slug) =>
  (versions.findLast(({ added }) => added.includes(slug)) ?? versions.at(-1)).version

/** The changelog is a page too. Its links are whole, because npm and GitHub show it as well. */
const news = () => {
  const text = changelog()
    .replace(/^# .*\n/, '')
    .replaceAll(`](${ADDRESS}/`, '](/')
  const [, note, body] = /^\s*([\s\S]*?)\n\n(?=## )([\s\S]*)$/.exec(text)
  return `---\ntitle: "What's new"\norder: 1000\ndescription: ${note.replaceAll('\n', ' ')}\n---\n${body}`
}

/** Those of the site first, then every file in `docs/guides`. One with the same name wins there. */
export function readGuides(folders = [join(root, 'docs/guides'), join(root, 'www/guides')]) {
  const found = new Map()
  const files = folders
    .filter((folder) => existsSync(folder))
    .flatMap((folder) =>
      readdirSync(folder).map((file) => [file, readFileSync(join(folder, file), 'utf8')]),
    )
  for (const [file, all] of [...files, ['whats-new.md', news()]]) {
    const slug = basename(file, extname(file))
    if (!/\.mdx?$/.test(file) || found.has(slug)) continue
    const [, head = '', text] = /^(?:---\n([\s\S]*?)\n---\n)?([\s\S]*)$/.exec(all)
    const field = (name) =>
      new RegExp(`^${name}: *(.*)$`, 'm').exec(head)?.[1].replace(/^(['"])(.*)\1$/, '$2')
    const body = text.replace(/^\s*# (.*)\n/, '')
    const idOf = namer()
    const bare = body.replace(/^```[\s\S]*?^```/gm, '')
    found.set(slug, {
      slug,
      title: field('title') ?? /^\s*# (.*)$/m.exec(text)?.[1] ?? slug,
      note: field('description') ?? '',
      order: Number(field('order') ?? 100),
      format: file.endsWith('x') ? 'mdx' : 'md',
      body,
      headings: [...bare.matchAll(/^(##|###) (.*)$/gm)].map(([, marks, words]) => {
        const said = words.replace(/[`*]|\[([^\]]*)\]\([^)]*\)/g, '$1')
        // A day behind a version is not part of its address.
        return {
          id: idOf(said.replace(/ \(\d{4}-\d\d-\d\d\)$/, '')),
          text: said,
          level: marks.length,
        }
      }),
    })
  }
  return [...found.values()].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
}

/** Gives the headings of a guide the ids that its contents and its links use. */
const withIds = (headings) => () => (tree) => {
  tree.children
    .filter(({ type, depth }) => type === 'heading' && (depth === 2 || depth === 3))
    .forEach((heading, i) => {
      heading.data = { hProperties: { id: headings[i]?.id } }
    })
}

/** Without what only works on the site: imports and components on lines of their own. */
const guideMarkdown = ({ title, note, body }) => {
  const plain = body
    .replace(/^<ReleaseNote \/>$/m, RELEASED ? '' : NOT_YET)
    .split(/(^```[\s\S]*?^```$)/m)
    .map((part, i) => (i % 2 ? part : part.replace(/^(import .*|<[A-Z].*\/>)\n/gm, '')))
    .join('')
  return `${[`# ${title}`, note, plain.trim()].filter(Boolean).join('\n\n')}\n`
}

/** Files beside the pages, for agents: their path and their text. */
export function readFiles(components, guides) {
  const guide = readFileSync(join(root, 'docs/start.md'), 'utf8')
  const start = RELEASED ? guide : guide.replace(/^# .*\n/, (title) => `${title}\n${NOT_YET}\n`)
  const link = (kind) => (page) => ({ ...page, link: `${ADDRESS}/${kind}/${page.slug}.md` })
  return new Map([
    ['/llms.txt', llmsOf(start, guides.map(link('guides')), components.map(link('components')))],
    ...components.map((page) => [`/components/${page.slug}.md`, pageOf(page)]),
    ...guides.map((guide) => [`/guides/${guide.slug}.md`, guideMarkdown(guide)]),
  ])
}

const NAME = 'virtual:dotzy/'

/** Gives the site `virtual:dotzy/pages` and what each page needs, loaded with that page. */
export function docs() {
  let read
  const all = () => {
    read ??= { components: readComponents(), guides: readGuides() }
    return read
  }
  const list = () => {
    const { components, guides } = all()
    const versions = readVersions()
    const pages = [
      ...guides.map(({ slug, title, note, headings }) => ({
        kind: 'guide',
        href: `/guides/${slug}`,
        title,
        note,
        group: 'Guides',
        words: [...(OTHER_NAMES[slug] ?? []), ...headings.map(({ text }) => text)],
      })),
      ...components.map(({ slug, demo, components, functions }) => ({
        kind: 'component',
        href: `/components/${slug}`,
        title: demo.title,
        note: demo.note,
        group: groupOf(demo.order),
        since: sinceOf(versions, slug),
        words: [
          ...new Set([
            ...(OTHER_NAMES[slug] ?? []),
            ...components.map(({ name }) => name),
            ...functions.map(({ name }) => name),
            ...components.flatMap(({ props }) => props.map(({ name }) => name)),
          ]),
        ].filter((name) => !['className', 'style', 'children', demo.title].includes(name)),
      })),
    ]
    const loads = [
      ...components.map(({ slug, folder }) => {
        const demo =
          slug === 'dotzy' ? '/provider.demo.tsx' : join(root, 'src', folder, `${folder}.demo.tsx`)
        return `'/components/${slug}': () => Promise.all([import('${demo}'), import('${NAME}component/${slug}')])`
      }),
      ...guides.map(({ slug }) => `'/guides/${slug}': () => import('${NAME}guide/${slug}')`),
    ]
    // In the first version everything is new, so nothing is.
    const news = versions.length > 1 ? versions[0].version : null
    return `export const pages = ${JSON.stringify(pages)}\nexport const latest = ${JSON.stringify(news)}\nexport const loads = {\n${loads.join(',\n')}\n}`
  }
  return {
    name: 'dotzy-docs',
    enforce: 'pre',
    resolveId: (id) => (id.startsWith(NAME) ? `\0${id}` : undefined),
    async load(id) {
      if (!id.startsWith(`\0${NAME}`)) return
      const [kind, slug] = id.slice(NAME.length + 1).split('/')
      if (kind === 'pages') return list()
      if (kind === 'component') {
        const { folder, demo, components, functions, types } = all().components.find(
          (page) => page.slug === slug,
        )
        const own = new Set(components.map(({ name }) => `${name}Props`))
        const { example, code, title, note } = demo
        return `export default ${JSON.stringify({
          folder,
          title,
          note,
          code,
          example,
          components,
          functions,
          types: types.filter(({ name }) => !own.has(name)),
        })}`
      }
      const { body, format, title, note, headings } = all().guides.find(
        (guide) => guide.slug === slug,
      )
      const made = await compile(
        { value: body, path: join(root, 'www/guides', `${slug}.${format}`) },
        { format, remarkPlugins: [remarkGfm, withIds(headings)] },
      )
      return `${made}\nexport const guide = ${JSON.stringify({ title, note, headings })}`
    },
    configureServer(server) {
      const again = (file) => {
        if (!/\/(src|docs|www\/guides)\/|CHANGELOG\.md$/.test(file)) return
        read = undefined
        for (const [id, module] of server.moduleGraph.idToModuleMap)
          if (id.startsWith(`\0${NAME}`)) server.moduleGraph.invalidateModule(module)
      }
      for (const event of ['change', 'add', 'unlink']) server.watcher.on(event, again)
      server.watcher.add([join(root, 'docs'), join(root, 'www/guides'), join(root, 'CHANGELOG.md')])
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0] ?? ''
        if (!/\.(md|txt)$/.test(path)) return next()
        const { components, guides } = all()
        const text = readFiles(components, guides).get(path)
        if (text === undefined) return next()
        response.setHeader('Content-Type', 'text/plain; charset=utf-8')
        response.end(text)
      })
    },
  }
}
