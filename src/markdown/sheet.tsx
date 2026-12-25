import { type ComponentPropsWithoutRef, memo, type ReactNode } from 'react'
import { Prose } from '../prose'
import { Footnotes } from '../side-note'
import {
  drawBlock,
  drawList,
  drawListItem,
  drawNote,
  isLoose,
  type ListItem,
  type MarkdownLabels,
  noteId,
  type Style,
} from './draw'
import type { MarkdownProps } from './markdown'
import type { Block, Parsed, ParseOptions } from './parse'

const LABELS: MarkdownLabels = {
  note: 'Note',
  tip: 'Tip',
  important: 'Important',
  warning: 'Warning',
  caution: 'Caution',
  footnotes: 'Footnotes',
  footnote: (number) => `Footnote ${number}`,
  back: (number, place) => `Back to the text, footnote ${number}, place ${place}`,
  done: 'Done',
  open: 'Not done',
  picture: (words, site) => (words ? `${words} (picture on ${site})` : `Picture on ${site}`),
}

export type Look = Pick<
  MarkdownProps,
  'components' | 'html' | 'images' | 'renderMath' | 'headingLevel' | 'idPrefix' | 'labels'
>

export const styleOf = (look: Look): Style => ({
  components: look.components ?? {},
  images: look.images ?? 'own',
  dropHtml: look.html === 'drop',
  renderMath: look.renderMath,
  headingLevel: look.headingLevel ?? 1,
  idPrefix: look.idPrefix,
  words: { ...LABELS, ...look.labels },
})

/** What the parser has to know of it. */
export const waysOf = ({ html, renderMath, idPrefix }: Look): Omit<ParseOptions, 'streaming'> => ({
  backslashMath: renderMath !== undefined,
  dropHtml: html === 'drop',
  idPrefix,
})

/** Whatever a page gives. `<Markdown>a {b}</Markdown>` is a list of texts. */
export function textIn(children: unknown): string {
  if (typeof children === 'string') return children
  if (typeof children === 'number' || typeof children === 'bigint') return String(children)
  return Array.isArray(children) ? children.map(textIn).join('') : ''
}

const Part = memo(function Part({ block, look }: { block: Block; look: Style }) {
  return drawBlock(block, look)
})

interface ItemProps {
  item: ListItem
  block: Block
  look: Style
  loose: boolean
}
const Item = memo(function Item({ item, block, look, loose }: ItemProps) {
  return drawListItem(item, block, look, loose)
})

/** A list is one element, however many blocks it came in. */
function List({ parts, look }: { parts: readonly Block[]; look: Style }) {
  const [first] = parts
  if (!first) return null
  const loose = parts.some(
    ({ node, goesOn, own }) =>
      node.type === 'list' && (isLoose(node) || (goesOn && /\n[ \t]*\n[ \t]*$/.test(own))),
  )
  const items = parts.flatMap((block) => {
    if (block.node.type !== 'list') return []
    const { children } = block.node
    const start = children[0]?.position?.start.offset ?? 0
    return children.map((item) => (
      <Item
        // Its place in the whole text, which stays when the item before it is finished.
        key={block.at + (item.position?.start.offset ?? 0) - start}
        item={item}
        block={block}
        look={look}
        loose={loose}
      />
    ))
  })
  return drawList(first, look, items)
}

function drawAll(blocks: readonly Block[], look: Style) {
  const drawn: ReactNode[] = []
  let parts: Block[] = []
  for (const block of blocks) {
    parts.push(block)
    if (block.goesOn) continue
    const [first] = parts
    if (first)
      drawn.push(
        first.node.type === 'list' ? (
          <List key={first.at} parts={parts} look={look} />
        ) : (
          <Part key={first.at} block={first} look={look} />
        ),
      )
    parts = []
  }
  return drawn
}

type SheetProps = Omit<ComponentPropsWithoutRef<'div'>, 'children'> & {
  parsed: Parsed
  look: Style
}

export function Sheet({ parsed: { blocks, notes }, look, className, ...rest }: SheetProps) {
  // While the text comes, a mark can stand before its note.
  const last = notes.findLastIndex(({ note }) => note !== undefined)
  const items = notes.slice(0, last + 1).map(({ label, note, block }) => ({
    id: noteId(label),
    content: note && block ? drawNote(note, block, look) : null,
  }))
  const level = Math.min(4, look.headingLevel + 1)
  return (
    <Prose {...rest} className={className ? `dz-markdown ${className}` : 'dz-markdown'}>
      <Footnotes
        items={items}
        label={look.words.footnotes}
        headingLevel={level === 2 || level === 3 ? level : 4}
        backLabel={look.words.back}
      >
        {drawAll(blocks, look)}
      </Footnotes>
    </Prose>
  )
}
