import {
  type ComponentPropsWithoutRef,
  type ComponentType,
  createElement,
  type ElementType,
  Fragment,
  type JSX,
  type ReactNode,
} from 'react'
import { Callout } from '../callout'
import type { Signal } from '../engine/signal'
import { Equation } from '../figure'
import { Heading } from '../heading'
import { Dots } from '../look/dots'
import { mdxComponents } from '../mdx'
import { FootnoteRef } from '../side-note'
import { Wire } from '../wire'
import { safeLink, siteOfPicture } from './address'
import { isMath } from './math'
import type { Block, Definition, MarkdownNode, Note } from './parse'
import { isClosed } from './pending'
import { WaitingMark } from './waiting'

type Tag =
  | ('h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p' | 'blockquote' | 'hr' | 'pre' | 'code')
  | ('a' | 'img' | 'strong' | 'em' | 'del' | 'br' | 'ul' | 'ol' | 'li' | 'input')
  | ('table' | 'thead' | 'tbody' | 'tr' | 'th' | 'td')

/** What to draw in place of an element: a component that takes its props, or another element. */
export type MarkdownComponents = {
  [Name in Tag]?:
    | ComponentType<ComponentPropsWithoutRef<Name>>
    | keyof JSX.IntrinsicElements
    | undefined
}

export interface MarkdownLabels {
  note: string
  tip: string
  important: string
  warning: string
  caution: string
  /** Over the notes at the end. */
  footnotes: string
  footnote: (number: number) => string
  back: (number: number, place: number) => string
  /** Of a task in a list. */
  done: string
  open: string
  /** The link in the place of a picture that is not loaded. */
  picture: (words: string, site: string) => string
}

/** Which pictures load: `own` from the site of the page, `all`, or those that a function allows. */
export type MarkdownImages = 'own' | 'all' | ((address: string) => boolean)

/** How everything is drawn. The same for all blocks. */
export interface Style {
  components: MarkdownComponents
  images: MarkdownImages
  dropHtml: boolean
  renderMath: ((tex: string, display: boolean) => ReactNode) | undefined
  headingLevel: number
  idPrefix: string | undefined
  /** Functions only where the page gave them: a server cannot hand its own to the browser. */
  words: Omit<MarkdownLabels, 'footnote' | 'back'> & Partial<MarkdownLabels>
}

interface Scene {
  block: Block
  style: Style
}

/** Deeper than anyone reads. What is in there is shown as it was written. */
const DEEPEST = 30

const ALERTS = {
  note: 'idle',
  tip: 'lit',
  important: 'lit',
  warning: 'strained',
  caution: 'failed',
} as const satisfies Record<string, Signal>
const isAlert = (name: string): name is keyof typeof ALERTS => Object.hasOwn(ALERTS, name)

const h5 = (props: ComponentPropsWithoutRef<'h5'>) => <Heading {...props} level={5} />
const h6 = (props: ComponentPropsWithoutRef<'h6'>) => <Heading {...props} level={6} />
const OURS: Partial<Record<Tag, ElementType>> = { ...mdxComponents, h5, h6 }
const elementOf = (tag: Tag, { style, block }: Scene): ElementType =>
  style.components[tag] ?? (block.plain ? undefined : OURS[tag]) ?? tag
const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const

/**
 * `id` in an address, whatever the label is made of. Its own start keeps `constructor` and its like
 * apart from what every object has.
 */
export const noteId = (label: string) =>
  `n-${label.replace(/[^a-z\d-]/g, (sign) => `_${sign.codePointAt(0)?.toString(16)}`)}`

export const drawBlock = (block: Block, style: Style): ReactNode =>
  draw(block.node, { block, style }, block.at)

type List = Extract<MarkdownNode, { type: 'list' }>
export type ListItem = List['children'][number]

/** Whether there are empty lines between the items, which makes paragraphs of them. */
export const isLoose = (list: List) =>
  list.spread === true || list.children.some((item) => item.spread)

/** The list itself. `items` are drawn one by one, because each of them can be finished. */
export function drawList(first: Block, style: Style, items: ReactNode) {
  const { node } = first
  if (node.type !== 'list') return null
  return createElement(
    elementOf(node.ordered ? 'ol' : 'ul', { block: first, style }),
    startOf(node),
    items,
  )
}

const startOf = ({ ordered, start }: List) =>
  ordered && start !== 1 && start !== null ? { start } : {}

export const drawListItem = (
  item: ListItem,
  block: Block,
  style: Style,
  loose: boolean,
): ReactNode => drawItem(item, { block, style }, loose, 0, 0, false)

/** Without a paragraph around its last words, so that the way back to the text stands after them. */
export function drawNote(note: Note, block: Block, style: Style): ReactNode {
  const scene = { block, style }
  const last = note.children.at(-1)
  return last?.type === 'paragraph'
    ? [...drawAll(note.children.slice(0, -1), scene, 1), drawAll(last.children, scene, 1)]
    : drawAll(note.children, scene, 1)
}

const drawAll = (
  nodes: readonly MarkdownNode[],
  scene: Scene,
  depth: number,
  inLink = false,
): ReactNode[] => nodes.map((node, i) => draw(node, scene, i, depth, inLink))

/** Elements and not components around them, because those of `mdxComponents` look at each other. */
function draw(node: MarkdownNode, scene: Scene, key: number, depth = 0, inLink = false): ReactNode {
  const { block, style } = scene
  const start = node.position?.start.offset
  if (depth > DEEPEST && 'children' in node)
    return block.source.slice(start, node.position?.end.offset)
  const make = (tag: Tag, props: object, children?: ReactNode) =>
    createElement(elementOf(tag, scene), { ...props, key }, children)
  const inside = (nodes: readonly MarkdownNode[], isLink = inLink) =>
    drawAll(nodes, scene, depth + 1, isLink)
  /** Of a list, a quote or a heading there may only be the sign yet. */
  const isEmpty = 'children' in node && node.children.length === 0 && block.open

  switch (node.type) {
    case 'text':
      return node.value
    case 'break':
      return make('br', {})
    case 'thematicBreak':
      return make('hr', {})
    case 'strong':
      return make('strong', {}, inside(node.children))
    case 'emphasis':
      return make('em', {}, inside(node.children))
    case 'delete':
      return make('del', {}, inside(node.children))

    case 'html': {
      // The one tag that Markdown has no other way for inside a table.
      if (/^<br\s*\/?>$/i.test(node.value)) return make('br', {})
      if (style.dropHtml) return null
      return node === block.node || depth === 0 || isBlockHtml(node, block)
        ? make('p', { className: 'dz-markdown-html' }, node.value)
        : node.value
    }

    case 'paragraph': {
      const [only, ...more] = node.children
      if (only?.type === 'inlineCode' && more.length === 0) {
        const from = only.position?.start.offset
        const display =
          from !== undefined && /^(?:\$\$|\\\[)/.test(block.source.slice(from, from + 2))
        if (display) return drawMath(only.value, true, scene, key, make)
      }
      return isEmpty ? null : make('p', {}, inside(node.children))
    }
    case 'heading': {
      if (isEmpty) return null
      const level = Math.min(6, node.depth + style.headingLevel - 1)
      const id = block.ids?.get(node)
      return make(HEADINGS[level - 1] ?? 'h6', id ? { id } : {}, inside(node.children))
    }

    case 'inlineCode':
      return isMath(block.source, start)
        ? drawMath(node.value.replace(/^`([\s\S]*)`$/, '$1'), false, scene, key, make)
        : make('code', {}, node.value)
    case 'code': {
      if (node.lang === 'math' || (!node.lang && isMath(block.source, start))) {
        const slice = block.source.slice(start, node.position?.end.offset)
        // Half a formula is another one, or none.
        if (style.renderMath && block.open && !isClosed(slice))
          return <Wire key={key} className="dz-markdown-wait" signal="busy" options={WAIT} />
        return drawMath(node.value, true, scene, key, make)
      }
      return make('pre', {}, drawCode(node.value, node.lang, node.meta, scene))
    }

    case 'link':
      return drawLink(node, inside(node.children, true))
    case 'linkReference':
      return drawLink(targetOf(node.identifier), inside(node.children, true))
    case 'image':
      return drawPicture(node, node.alt)
    case 'imageReference':
      return drawPicture(targetOf(node.identifier), node.alt)
    case 'footnoteReference':
      if (block.plain) return `[^${node.label ?? node.identifier}]`
      return block.targets.get(`^${node.identifier}`) === 'waiting' ? (
        <WaitingMark key={key} label={node.identifier} />
      ) : (
        <FootnoteRef key={key} id={noteId(node.identifier)} label={style.words.footnote} />
      )

    case 'blockquote':
      return isEmpty
        ? null
        : ((block.plain ? null : drawAlert()) ?? make('blockquote', {}, inside(node.children)))
    case 'list': {
      const loose = isLoose(node)
      const items = node.children.map((item, i) => drawItem(item, scene, loose, i, depth, inLink))
      return make(node.ordered ? 'ol' : 'ul', startOf(node), items)
    }
    case 'table': {
      const [first, ...rows] = node.children
      const width = first?.children.length ?? 0
      const row = (cells: readonly MarkdownNode[], tag: 'th' | 'td', i: number) =>
        createElement(
          elementOf('tr', scene),
          { key: i },
          // A row may have fewer cells than the first one, or more.
          Array.from(
            { length: block.plain ? Math.min(width, cells.length) : width },
            (_, column) => {
              const cell = cells[column]
              const align = node.align?.[column]
              return createElement(
                elementOf(tag, scene),
                {
                  key: column,
                  ...(tag === 'th' && { scope: 'col' }),
                  ...(align && { style: { textAlign: align } }),
                },
                cell && 'children' in cell
                  ? drawAll(cell.children, scene, depth + 3, inLink)
                  : null,
              )
            },
          ),
        )
      return make('table', {}, [
        createElement(
          elementOf('thead', scene),
          { key: 'head' },
          row(first?.children ?? [], 'th', 0),
        ),
        rows.length > 0 &&
          createElement(
            elementOf('tbody', scene),
            { key: 'body' },
            rows.map(({ children }, i) => row(children, 'td', i)),
          ),
      ])
    }
    default:
      // What a link or a mark leads to. It is drawn where it belongs.
      return null
  }

  function targetOf(label: string): Definition | undefined {
    if (block.plain) return undefined
    const target = block.targets.get(label)
    return typeof target === 'object' ? target : undefined
  }

  function drawLink(to: Pick<Definition, 'url' | 'title'> | undefined, children: ReactNode) {
    const href = to && safeLink(to.url)
    if (!href || inLink) return <Fragment key={key}>{children}</Fragment>
    const prefix = href.startsWith('#') && style.idPrefix
    return make(
      'a',
      {
        href: prefix ? `#${prefix}${href.slice(1)}` : href,
        ...(to.title && { title: to.title }),
      },
      children,
    )
  }

  function drawPicture(
    to: Pick<Definition, 'url' | 'title'> | undefined,
    alt: string | null | undefined,
  ) {
    const words = alt ?? ''
    if (!to) return words
    const { images } = style
    const address = safeLink(to.url)
    const site = address && siteOfPicture(address)
    const isWeb = site === 'own' || /^https?:/i.test(address ?? '')
    const isAllowed = (allows: (url: string) => boolean) => {
      try {
        return allows(to.url)
      } catch {
        // Such as `new URL(url)` with an address that is not a whole one.
        return false
      }
    }
    const loads =
      typeof images === 'function' ? isAllowed(images) : images === 'all' ? isWeb : site === 'own'
    if (loads)
      return make('img', {
        src: address ?? to.url,
        alt: words,
        ...(to.title && { title: to.title }),
      })
    if (inLink || !address || !site || site === 'own') return words
    return make('a', { href: address }, style.words.picture(words, site))
  }

  /** `> [!NOTE]`, as GitHub writes it. */
  function drawAlert(): ReactNode {
    if (node.type !== 'blockquote') return null
    const [first, ...others] = node.children
    if (first?.type !== 'paragraph') return null
    const [mark, ...words] = first.children
    if (mark?.type !== 'text') return null
    const [all, name = ''] = /^\[!([a-z]+)\][ \t]*(?:\n|$)/i.exec(mark.value) ?? []
    const kind = name.toLowerCase()
    if (all === undefined || !isAlert(kind) || (!all.endsWith('\n') && words.length > 0))
      return null
    const rest = mark.value.slice(all.length)
    const text = rest ? [{ ...mark, value: rest }, ...words] : words
    const body = text.length > 0 ? [{ ...first, children: text }, ...others] : others
    const signal = ALERTS[kind]
    return (
      // Its title says what it is, so the name of the wire would say it twice.
      <Callout key={key} title={style.words[kind]} signal={signal} signalLabels={{ [signal]: '' }}>
        {body.length > 0 ? inside(body) : null}
      </Callout>
    )
  }
}

function drawItem(
  item: ListItem,
  scene: Scene,
  loose: boolean,
  key: number,
  depth: number,
  inLink: boolean,
) {
  const isTask = typeof item.checked === 'boolean'
  const content: ReactNode[] = item.children.map((child, n) =>
    loose || child.type !== 'paragraph'
      ? draw(child, scene, n, depth + 2, inLink)
      : createElement(
          Fragment,
          { key: n },
          n > 0 ? '\n' : null,
          drawAll(child.children, scene, depth + 2, inLink),
        ),
  )
  return createElement(
    elementOf('li', scene),
    isTask && !scene.block.plain ? { key, className: 'dz-markdown-task' } : { key },
    isTask ? drawTask(item.checked === true, scene) : null,
    isTask && !scene.block.plain ? <div className="dz-markdown-task-text">{content}</div> : content,
  )
}

function drawTask(done: boolean, { block, style: { components, words } }: Scene) {
  if (block.plain) return done ? '[x] ' : '[ ] '
  const own: ElementType | undefined = components.input
  if (own)
    return createElement(own, { type: 'checkbox', checked: done, disabled: true, readOnly: true })
  return (
    <span
      role="img"
      aria-label={done ? words.done : words.open}
      className="dz-pick dz-markdown-tick"
      data-checked={done || undefined}
    >
      <Dots />
    </span>
  )
}

const WAIT = { taper: false, swell: 0.5, sag: 5, gap: 7, every: 70 } as const

/** HTML that stands by itself, and not in a sentence. */
const isBlockHtml = (node: MarkdownNode, block: Block) =>
  /(?:^|\n)[ \t>]*$/.test(block.source.slice(0, node.position?.start.offset ?? 0).slice(-200)) &&
  'value' in node &&
  node.value.includes('\n')

type Make = (tag: Tag, props: object, children?: ReactNode) => ReactNode

function drawMath(tex: string, display: boolean, scene: Scene, key: number, make: Make) {
  const { block, style } = scene
  let drawn: ReactNode
  try {
    drawn = block.plain ? undefined : style.renderMath?.(tex.trim(), display)
  } catch {
    // A formula with a mistake in it. What was written says more than nothing.
  }
  if (drawn === undefined || drawn === null || drawn === false)
    return display ? make('pre', {}, drawCode(tex, 'tex', undefined, scene)) : make('code', {}, tex)
  if (display)
    return (
      <Equation key={key} text={tex.trim()} dir="ltr">
        {drawn}
      </Equation>
    )
  return (
    <span key={key} className="dz-markdown-math" dir="ltr">
      {drawn}
    </span>
  )
}

/** `ts title="src/hold.ts" {2,4-6}`: the language, a name to stand above, and lines to mark. */
function drawCode(
  code: string,
  language: string | null | undefined,
  meta: string | null | undefined,
  scene: Scene,
) {
  const [, , title] = /(?:^|\s)(?:title|filename)=(["'])(.*?)\1/.exec(meta ?? '') ?? []
  // It becomes a class, and another word in it would be a class of the page.
  const [name] = /\S+/.exec(language ?? '') ?? []
  const [, lines] = /\{([\d,\s-]+)\}/.exec(meta ?? '') ?? []
  return createElement(
    elementOf('code', scene),
    {
      ...(name && { className: `language-${name}` }),
      ...(title && { 'data-title': title }),
      ...(lines && { 'data-lines': lines }),
    },
    code,
  )
}
