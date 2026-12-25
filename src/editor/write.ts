import { gfmToMarkdown } from 'mdast-util-gfm'
import { toMarkdown } from 'mdast-util-to-markdown'
import type { Fragment, Mark, Node } from 'prosemirror-model'
import { ALERT_KINDS } from './schema'

type Tree = Parameters<typeof toMarkdown>[0]
type Of<Type extends Tree['type']> = Extract<Tree, { type: Type }>
type Phrasing = Of<'paragraph'>['children'][number]
type Flow = Of<'blockquote'>['children'][number]

const OPTIONS = {
  extensions: [gfmToMarkdown()],
  bullet: '-',
  emphasis: '*',
  rule: '-',
  fences: true,
  listItemIndent: 'one',
  // Two dollar signs on a line would make a formula of what was only words.
  unsafe: [{ character: '$', after: '[^\\s$][^$\\n]*\\$', inConstruct: 'phrasing' }],
} as const satisfies Parameters<typeof toMarkdown>[1]

interface Piece {
  node: Node
  marks: readonly Mark[]
  text: string
}

/** What stays as it is inside a mark, and cannot have one of its own. */
function leaf({ node, text }: Piece): Phrasing | undefined {
  if (node.isText) return { type: 'text', value: text }
  if (node.type.name === 'hard_break') return { type: 'break' }
  if (node.type.name === 'raw_inline') return { type: 'html', value: node.attrs.source }
  if (node.type.name === 'image') {
    const { src, alt, title } = node.attrs
    return { type: 'image', url: src, alt, title: title || null }
  }
  return undefined
}

function wrap(mark: Mark, children: Phrasing[]): Phrasing[] {
  switch (mark.type.name) {
    case 'link':
      return [{ type: 'link', url: mark.attrs.href, title: mark.attrs.title || null, children }]
    case 'em':
      return [{ type: 'emphasis', children }]
    case 'strong':
      return [{ type: 'strong', children }]
    case 'strike':
      return [{ type: 'delete', children }]
    default:
      return children
  }
}

const has = (piece: Piece | undefined, mark: Mark) => piece?.marks.some((each) => mark.eq(each))
const without = (piece: Piece, mark: Mark) => ({
  ...piece,
  marks: piece.marks.filter((each) => !mark.eq(each)),
})
const isSpace = (piece: Piece | undefined) => piece?.node.isText === true && !piece.text.trim()

/** Marks on a row of pieces as elements in each other: the one that goes furthest is outermost. */
function nest(pieces: readonly Piece[]): Phrasing[] {
  const out: Phrasing[] = []
  let at = 0
  while (at < pieces.length) {
    const piece = pieces[at]
    if (!piece) break
    let best: Mark | undefined
    let end = at + 1
    for (const mark of piece.marks) {
      if (mark.type.name === 'code') continue
      let to = at + 1
      while (has(pieces[to], mark)) to += 1
      if (!best || to > end) {
        best = mark
        end = to
      }
    }
    if (best) {
      const mark = best
      const inside = pieces.slice(at, end).map((each) => without(each, mark))
      // `** a **` is not bold, so spaces stand outside.
      let from = 0
      let to = inside.length
      if (mark.type.name !== 'link') {
        while (from < to && isSpace(inside[from])) from += 1
        while (to > from && isSpace(inside[to - 1])) to -= 1
      }
      out.push(...nest(inside.slice(0, from)))
      if (to > from) out.push(...wrap(mark, nest(inside.slice(from, to))))
      out.push(...nest(inside.slice(to)))
      at = end
      continue
    }
    const made = piece.marks.length
      ? ({ type: 'inlineCode', value: piece.text } as const)
      : leaf(piece)
    if (made) out.push(made)
    at += 1
  }
  return out
}

/** Spaces at the edges of the marks of one text go outside them, so they become pieces. */
function phrasing(content: Fragment): Phrasing[] {
  const pieces: Piece[] = []
  content.forEach((node) => {
    const { marks } = node
    const text = node.text ?? ''
    if (!node.isText || marks.length === 0 || marks.some((mark) => mark.type.name === 'code')) {
      pieces.push({ node, marks, text })
      return
    }
    const [, before = '', words = '', after = ''] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? []
    for (const part of [before, words, after]) if (part) pieces.push({ node, marks, text: part })
  })
  return nest(pieces)
}

const each = <T>(node: Node, make: (child: Node) => T): T[] => {
  const made: T[] = []
  node.forEach((child) => {
    made.push(make(child))
  })
  return made
}

/** An empty paragraph means nothing in Markdown. */
const flowOf = (node: Node): Flow[] =>
  each(node, (child) => child)
    .filter((child) => child.type.name !== 'paragraph' || child.childCount > 0)
    .map(treeOf)

function treeOf(node: Node): Flow {
  const { attrs } = node
  switch (node.type.name) {
    case 'heading':
      return { type: 'heading', depth: attrs.level, children: phrasing(node.content) }
    case 'blockquote': {
      const children = flowOf(node)
      // Only a known kind: a clipboard can claim any.
      if (!ALERT_KINDS.includes(attrs.alert)) return { type: 'blockquote', children }
      const mark: Phrasing = { type: 'html', value: `[!${String(attrs.alert).toUpperCase()}]` }
      const [first, ...others] = children
      return {
        type: 'blockquote',
        children:
          first?.type === 'paragraph'
            ? [
                {
                  type: 'paragraph',
                  children: [mark, { type: 'text', value: '\n' }, ...first.children],
                },
                ...others,
              ]
            : [{ type: 'paragraph', children: [mark] }, ...children],
      }
    }
    case 'code_block':
      return {
        type: 'code',
        lang: attrs.lang || null,
        meta: attrs.meta || null,
        value: node.textContent,
      }
    case 'raw_block':
      return { type: 'html', value: node.textContent }
    case 'horizontal_rule':
      return { type: 'thematicBreak' }
    case 'bullet_list':
    case 'ordered_list':
      return {
        type: 'list',
        ordered: node.type.name === 'ordered_list',
        start: attrs.order ?? null,
        spread: !attrs.tight,
        children: each(node, (item) => ({
          type: 'listItem',
          checked: item.attrs.checked,
          spread: !attrs.tight,
          children: flowOf(item),
        })),
      }
    case 'table':
      return {
        type: 'table',
        align: node.firstChild ? each(node.firstChild, (cell) => cell.attrs.align) : [],
        children: each(node, (row) => ({
          type: 'tableRow',
          children: each(row, (cell) => ({
            type: 'tableCell',
            children: phrasing(cell.content),
          })),
        })),
      }
    default:
      return { type: 'paragraph', children: phrasing(node.content) }
  }
}

const isList = (node: Node) => /_list$/.test(node.type.name)

/**
 * Writes documents as Markdown, one block at a time, and remembers each. A node never changes, so
 * after a key only the block that was typed in is written again.
 */
export function writer() {
  const written = new WeakMap<Node, [string?, string?]>()
  const block = (node: Node, other: boolean) => {
    const kept = written.get(node) ?? []
    let text = kept[other ? 1 : 0]
    if (text === undefined) {
      const options = other ? ({ ...OPTIONS, bullet: '*', bulletOrdered: ')' } as const) : OPTIONS
      const isEmpty = node.type.name === 'paragraph' && node.childCount === 0
      text = isEmpty
        ? ''
        : toMarkdown({ type: 'root', children: [treeOf(node)] }, options).replace(/\n$/, '')
      kept[other ? 1 : 0] = text
      written.set(node, kept)
    }
    return text
  }
  return (doc: Node | Fragment): string => {
    const parts: string[] = []
    let before: Node | undefined
    let other = false
    doc.forEach((node) => {
      // Two lists in a row would be one, so the second gets another sign.
      other = isList(node) && before?.type === node.type && !other
      const text = block(node, other)
      if (!text) return
      parts.push(text)
      before = node
    })
    return parts.join('\n\n')
  }
}
