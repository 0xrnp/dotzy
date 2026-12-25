import { fromMarkdown } from 'mdast-util-from-markdown'
import { gfmFromMarkdown } from 'mdast-util-gfm'
import { gfm } from 'micromark-extension-gfm'
import { slugOf } from '../heading/text'
import { fewerSigns, roomFor, weightOf } from './limits'
import { isMath, math } from './math'
import { held, isClosed, lastLeaf } from './pending'

export type MarkdownNode = ReturnType<typeof fromMarkdown>['children'][number]
type Of<Type extends MarkdownNode['type']> = Extract<MarkdownNode, { type: Type }>
export type Definition = Of<'definition'>
export type Note = Of<'footnoteDefinition'>

/** What a label in brackets leads to. What has not come yet is `waiting`. */
export type Target = Definition | 'note' | 'waiting'

/** `true` for one that is written as a mark or a link, so that what it leads to is still to come. */
type Labels = ReadonlyMap<string, boolean>

/** A paragraph, a list, a table: what stands at the outermost level. */
export interface Block {
  /** Where its first line starts in the whole text. That is what makes it itself. */
  at: number
  end: number
  /** The end of the line that shows that it is over. A change after that leaves it as it is. */
  proof: number
  node: MarkdownNode
  /** What the positions in `node` count in. */
  source: string
  /** The text of this block alone. */
  own: string
  /** Everything in brackets, which may point at something elsewhere in the text. */
  labels: Labels
  /** Where those lead that lead somewhere. */
  targets: ReadonlyMap<string, Target>
  definitions: readonly Definition[]
  notes: readonly Note[]
  /** The labels of the notes that it points at. */
  marks: readonly string[]
  /** Its headings, and the ids that their words make. */
  headings: ReadonlyMap<MarkdownNode, string>
  /** It may still grow, so what is not closed in it is not a mistake. */
  open: boolean
  /** A list whose next items are the next block, so that one more item is all there is to read. */
  goesOn: boolean
  /** About how much HTML it becomes, beyond its words. */
  weight: number
  /** The text has become too much before it, so it is drawn without anything around its words. */
  plain: boolean
  /** Ids of its headings, for those that do not find one themselves. */
  ids?: ReadonlyMap<MarkdownNode, string> | undefined
}

export interface NoteEntry {
  label: string
  /** Missing while it has not come yet. */
  note: Note | undefined
  block: Block | undefined
}

export interface Parsed {
  blocks: readonly Block[]
  /** In the order in which the text points at them, which is their number. */
  notes: readonly NoteEntry[]
}

export interface ParseOptions {
  streaming: boolean
  /** `\(a\)` and `\[a\]` are formulas too. */
  backslashMath: boolean
  dropHtml: boolean
  idPrefix: string | undefined
}

/** The parser is slower than linear in long texts, so it gets them in pieces. */
const PIECE = 4000
/** A paragraph that is longer than this goes on as another one. */
const LONGEST_PARAGRAPH = 16_000
/** These would be something else without their first line. */
const INDIVISIBLE: readonly string[] = ['code', 'html', 'table']
/** A hundred lists and quotes in each other. The parser takes a second for a few thousand. */
const TOO_DEEP = /^(?:[ \t]*(?:>|(?:[-+*]|\d{1,9}[.)])(?=[ \t]))){100}/m
/** Where a line is too long to wait for its end. */
const LONGEST_LINE = 64_000

const tree = [gfmFromMarkdown()]
const plainGfm = gfm()

type Targets = ReadonlyMap<string, Target>

const labelOf = (written: string) =>
  written
    .replace(/[\t\n\r ]+/g, ' ')
    .trim()
    .toLowerCase()
    // As the parser does it: some letters are the same only in capitals.
    .toUpperCase()
    .toLowerCase()

function labelsIn(text: string): Labels {
  const labels = new Map<string, boolean>()
  if (!text.includes('[')) return labels
  for (const found of text.matchAll(/\[((?:[^[\]\\]|\\[\s\S]){1,999})\]/g)) {
    const label = labelOf(found[1] ?? '')
    // `[^1]`, or the second part of `[words][label]`.
    const points = /^\^[\p{L}\p{N}_-]+$/u.test(label) || text.charAt(found.index - 1) === ']'
    if (label) labels.set(label, points || (labels.get(label) ?? false))
  }
  return labels
}

/** What looks like an address or a note of its own, though it may stand in code. */
function hopedIn(text: string): Targets {
  const starts = text.matchAll(
    /^(?:[ \t>]|(?:[-+*]|\d{1,9}[.)])[ \t]){0,20}\[((?:[^[\]\\]|\\[\s\S]){1,999})\]:/gm,
  )
  return new Map(
    [...starts].map(([, written = '']) => {
      const label = labelOf(written)
      return [label, label.startsWith('^') ? 'note' : 'waiting'] as const
    }),
  )
}

/** Stands before a text and tells the parser which labels lead somewhere. */
function known(targets: Targets) {
  if (targets.size === 0) return ''
  const labels = [...targets.keys()].map((label) => `[${label}]: <#>\n\n`)
  // Lines without one between them, and indented text at the start, would belong to a note.
  return `${labels.join('')}***\n\n`
}

const startOf = (node: MarkdownNode) => node.position?.start.offset ?? 0
const lineStart = (text: string, at: number) => (at === 0 ? 0 : text.lastIndexOf('\n', at - 1) + 1)
const childrenOf = (node: MarkdownNode): readonly MarkdownNode[] =>
  'children' in node ? node.children : []

/** Everything in it, in the order of the text. Not by calling itself, because it can be deep. */
function* within(nodes: readonly MarkdownNode[]) {
  const rest = nodes.toReversed()
  for (let next = rest.pop(); next; next = rest.pop()) {
    yield next
    // A note stands at the end, wherever it was written.
    if (next.type !== 'footnoteDefinition')
      for (const child of childrenOf(next).toReversed()) rest.push(child)
  }
}

const marksIn = (nodes: readonly MarkdownNode[]) =>
  [...within(nodes)].flatMap((node) => (node.type === 'footnoteReference' ? node.identifier : []))

const wordsOf = (heading: MarkdownNode) =>
  [...within([heading])].map((node) => ('value' in node ? node.value : '')).join('')

type Place = Pick<Block, 'at' | 'end' | 'proof' | 'own'>

/** `nodes` is the block and what stands in the same lines before it, which draws nothing. */
function blockOf(nodes: MarkdownNode[], source: string, place: Place, targets: Targets) {
  const labels = labelsIn(place.own)
  const all = [...within(nodes)]
  const node = nodes.at(-1)
  if (!node) return []
  const notes = all.filter((each) => each.type === 'footnoteDefinition')
  const block: Block = {
    ...place,
    node,
    source,
    labels,
    open: false,
    goesOn: false,
    plain: false,
    weight: weightIn(all, notes, targets),
    targets: new Map([...targets].filter(([label]) => labels.has(label))),
    definitions: all.filter((each) => each.type === 'definition'),
    notes,
    marks: all.flatMap((each) => (each.type === 'footnoteReference' ? each.identifier : [])),
    headings: new Map(
      all.flatMap((each) =>
        each.type === 'heading' ? [[each, slugOf(wordsOf(each))] as const] : [],
      ),
    ),
  }
  return [block]
}

const weightIn = (all: readonly MarkdownNode[], notes: readonly Note[], targets: Targets) =>
  weightOf([...all, ...within(notes.flatMap((note) => note.children))], (label) => {
    const target = targets.get(label)
    return typeof target === 'object' ? target.url.length + (target.title?.length ?? 0) : 0
  })

const sameTarget = (a: Target | undefined, b: Target | undefined) =>
  a === b ||
  (typeof a === 'object' && typeof b === 'object' && a.url === b.url && a.title === b.title)

const sameTargets = (a: Targets, b: Targets) =>
  a.size === b.size && [...a].every(([label, target]) => sameTarget(target, b.get(label)))

const sameLabels = (a: Targets, b: Targets) =>
  a.size === b.size && [...a.keys()].every((label) => b.has(label))

/** How many characters two texts have in common at their start. */
function common(a: string, b: string) {
  let same = 0
  let different = Math.min(a.length, b.length) + 1
  while (different - same > 1) {
    const middle = (same + different) >> 1
    if (a.slice(same, middle) === b.slice(same, middle)) same = middle
    else different = middle
  }
  return same
}

/** The end of a line near `at`, or a space where a line is too long to wait for its end. */
function cutNear(text: string, from: number, at: number) {
  if (at >= text.length) return text.length
  const line = text.indexOf('\n', at)
  const end = line < 0 ? text.length : line + 1
  if (end - at < LONGEST_LINE) return end
  const space = text.lastIndexOf(' ', at)
  return space > from ? space + 1 : at
}

/** A block is over when the one after it has begun with a whole line. */
function isOver(blocks: readonly Block[], i: number) {
  const block = blocks[i]
  const next = blocks[i + 1]
  if (!block || !next?.own.includes('\n')) return false
  // The line after an address can still be its title.
  const mayGoOn = block.node.type === 'definition' && next.node.type === 'paragraph'
  return !mayGoOn || i + 2 < blocks.length || /\n[ \t]*\n/.test(block.own)
}

/** A list at the end as two: the items that are over, and those that may still change. */
function withoutOver(blocks: readonly Block[], head: number, at: number): readonly Block[] {
  const list = blocks.at(-1)
  if (list?.node.type !== 'list') return blocks
  const { node, source, own } = list
  const from = node.children.map((item) => lineStart(source, startOf(item)) - head + at - list.at)
  const last = from.findLastIndex((start) => own.includes('\n', start))
  const cut = from[last]
  if (last < 1 || cut === undefined) return blocks
  const line = list.at + own.indexOf('\n', cut) + 1
  const place = { at: list.at, end: list.at + cut, proof: line, own: own.slice(0, cut) }
  const rest = { at: list.at + cut, end: list.end, proof: list.proof, own: own.slice(cut) }
  const { targets } = list
  const over = { ...node, children: node.children.slice(0, last) }
  const open = { ...node, start: null, children: node.children.slice(last) }
  return [
    ...blocks.slice(0, -1),
    ...blockOf([over], source, place, targets).map((block) => ({ ...block, goesOn: true })),
    ...blockOf([open], source, rest, targets),
  ]
}

/**
 * Reads a text, and remembers what it read. When the text comes again with more at its end, or with
 * a change in it, only what was not finished or is not the same is read again. It holds nothing that
 * does not follow from the text, so it can be asked while React renders.
 */
export class Reader {
  #text = ''
  #options: ParseOptions | undefined
  /** Nothing after them can change these, but for what their labels lead to. */
  #finished: readonly Block[] = []
  #known: Targets = new Map()
  #result: Parsed = { blocks: [], notes: [] }

  read(text: string, options: ParseOptions): Parsed {
    const old = this.#options
    const sameWay =
      old?.backslashMath === options.backslashMath &&
      old.dropHtml === options.dropHtml &&
      old.idPrefix === options.idPrefix
    if (sameWay && text === this.#text && old.streaming === options.streaming) return this.#result
    if (!sameWay) this.#finished = []
    else if (!text.startsWith(this.#text)) {
      const same = common(text, this.#text)
      const changed = this.#finished.findIndex((block) => block.proof > same)
      if (changed >= 0) this.#finished = this.#finished.slice(0, changed)
    }
    this.#text = text
    this.#options = options

    const seen = new Map<string, Target>()
    const learn = (blocks: readonly Block[]) => {
      for (const { definitions, notes } of blocks) {
        for (const definition of definitions)
          if (!seen.has(definition.identifier)) seen.set(definition.identifier, definition)
        for (const note of notes) seen.set(`^${note.identifier}`, 'note')
      }
    }
    const targetsOf = (labels: Labels, hoped?: Targets) =>
      new Map(
        [...labels].flatMap(([label, points]) => {
          const target =
            seen.get(label) ??
            hoped?.get(label) ??
            (options.streaming && points ? 'waiting' : undefined)
          return target ? [[label, target] as const] : []
        }),
      )

    learn(this.#finished)
    const already = this.#finished.length
    const finished = [...this.#finished]
    let tail: readonly Block[] = []
    let at = finished.at(-1)?.end ?? 0
    let size = PIECE
    // A piece is read once when what comes after it is known, and twice when it is not.
    const hoped = hopedIn(text.slice(at))
    while (at < text.length) {
      const piece = text.slice(at, cutNear(text, at, at + size))
      const isLast = at + piece.length === text.length
      const read = this.#blocks(piece, at, targetsOf(labelsIn(piece), hoped), isLast)
      const blocks = withoutOver(read.blocks, read.head, at)
      const over = blocks.findIndex((_, i) => !isOver(blocks, i))
      let whole = read.failed || over < 0 ? blocks : blocks.slice(0, over)
      if (isLast && !read.failed) {
        finished.push(...whole)
        learn(whole)
        tail = blocks.slice(whole.length)
        const [first] = tail
        if (options.streaming && first)
          tail = this.#pending(tail, first.at, read.head + first.at - at, targetsOf)
        learn(tail)
        break
      }
      const kind = blocks[0]?.node.type ?? ''
      const isLong = piece.length >= LONGEST_PARAGRAPH && !INDIVISIBLE.includes(kind)
      if (whole.length === 0 && isLong) whole = blocks
      const end = whole.at(-1)?.end ?? (blocks.length === 0 ? at + piece.length : at)
      size = end === at ? size * 4 : PIECE
      finished.push(...whole)
      learn(whole)
      at = end
    }

    // A link may stand long before the address that it leads to.
    const settled = (block: Block): Block => {
      const targets = targetsOf(block.labels)
      if (sameTargets(targets, block.targets)) return block
      // The parser only asks whether a label leads somewhere, not where.
      if (sameLabels(targets, block.targets)) {
        const weight = weightIn([...within([block.node])], block.notes, targets)
        return { ...block, targets, weight }
      }
      const { blocks } = this.#blocks(block.own, block.at, targets, true)
      const [again] = blocks
      if (!again || blocks.length > 1) return block
      const { end, proof, open, goesOn } = block
      return { ...again, end, proof, open, goesOn }
    }
    const news =
      sameTargets(seen, this.#known) && old?.streaming === options.streaming ? already : 0
    const settle = (blocks: readonly Block[], from = 0) =>
      blocks.map((block, i) => (i < from || block.labels.size === 0 ? block : settled(block)))
    // The same end again, such as one that waits for its next word, does not have to be drawn again.
    const drawn = this.#result.blocks.slice(already)
    const kept = settle(tail).map(
      (block) =>
        drawn.find(
          (other) =>
            sameWay &&
            other.at === block.at &&
            other.own === block.own &&
            other.open === block.open &&
            sameTargets(other.targets, block.targets),
        ) ?? block,
    )
    const all = withinRoom([...settle(finished, news), ...kept], roomFor(text))
    const blocks = withIds(all, options.idPrefix)
    this.#known = seen
    this.#finished = blocks.slice(0, finished.length)
    this.#result = { blocks, notes: notesOf(blocks) }
    return this.#result
  }

  #nodes(text: string, targets: Targets, blockMath = true) {
    const options = this.#options
    const head = known(targets)
    const source = head + text
    const syntax = math(options?.backslashMath ?? false, blockMath)
    const { children } = fromMarkdown(source, {
      // The last one is asked first.
      extensions: [plainGfm, syntax, fewerSigns()],
      mdastExtensions: tree,
    })
    return {
      source,
      head: head.length,
      nodes: children.filter((node) => startOf(node) >= head.length),
    }
  }

  /** The blocks of a piece that starts at `at` in the whole text. */
  #blocks(
    piece: string,
    at: number,
    targets: Targets,
    isLast: boolean,
  ): { blocks: Block[]; head: number; failed: boolean } {
    try {
      if (TOO_DEEP.test(piece)) throw new RangeError('too deep')
      let read = this.#nodes(piece, targets)
      const leaf = lastLeaf(read.nodes)
      // A formula that never ends is none, and would take the rest of the text with it.
      if (isLast && !this.#options?.streaming && leaf?.type === 'code') {
        const slice = read.source.slice(startOf(leaf), leaf.position?.end.offset)
        if (isMath(slice, 0) && !isClosed(slice)) read = this.#nodes(piece, targets, false)
      }
      const { nodes, source, head } = read
      const starts = nodes.map((node) => lineStart(source, startOf(node)) - head)
      // The parser counts the addresses right above an underlined heading as a part of it.
      let above: MarkdownNode[] = []
      const blocks = nodes.flatMap((node, i) => {
        const from = starts[i] ?? 0
        const next = starts[i + 1]
        above.push(node)
        if (next === from) return []
        const all = above
        above = []
        const to = next ?? piece.length
        const line = next === undefined ? -1 : piece.indexOf('\n', next)
        const place = {
          at: at + from,
          end: at + to,
          proof: at + (line < 0 ? piece.length : line + 1),
          own: piece.slice(from, to),
        }
        return blockOf(all, source, place, targets)
      })
      return { blocks, head, failed: false }
    } catch {
      // Thousands of quotes in each other are too much for the parser. That paragraph stays as it is.
      const gap = /\S[ \t]*\n[ \t]*\n/.exec(piece)
      const own = gap ? piece.slice(0, gap.index + gap[0].length) : piece
      if (own.length < piece.length)
        return { ...this.#blocks(own, at, targets, false), failed: true }
      const end = at + own.length
      const node: MarkdownNode = { type: 'paragraph', children: [{ type: 'text', value: own }] }
      const place = { at, end, proof: end, own }
      return { blocks: blockOf([node], own, place, new Map()), head: 0, failed: true }
    }
  }

  /**
   * The end of a text that still grows, with everything closed that is open in it. `shift` is where
   * `at` is in what the positions of these blocks count in.
   */
  #pending(
    tail: readonly Block[],
    at: number,
    shift: number,
    targetsOf: (labels: Labels) => Targets,
  ): readonly Block[] {
    if (!this.#options) return tail
    const text = tail.map((block) => block.own).join('')
    const read = (part: string) => this.#nodes(part, new Map()).nodes
    const first = { nodes: tail.map((block) => block.node), shift }
    const whole = held(text, first, read, this.#options)
    const blocks =
      whole === text ? tail : this.#blocks(whole, at, targetsOf(labelsIn(whole)), true).blocks
    const last = blocks.at(-1)
    if (!last) return blocks
    if (!/\s$/.test(text)) withoutLastAddress(last.node)
    return [...blocks.slice(0, -1), { ...last, open: true }]
  }
}

/** An address in the text that still grows leads to the wrong place, so it is only words yet. */
function withoutLastAddress(node: MarkdownNode) {
  let within: MarkdownNode | undefined = lastLeaf([node])
  while (
    within?.type === 'paragraph' ||
    within?.type === 'heading' ||
    within?.type === 'tableCell' ||
    within?.type === 'strong' ||
    within?.type === 'emphasis' ||
    within?.type === 'delete'
  ) {
    const last = within.children.at(-1)
    // A full stop at the end does not belong to the address, until more comes after it.
    const isMore = last?.type === 'text' && !/\s/.test(last.value)
    const at = within.children.length - (isMore ? 2 : 1)
    const link = within.children[at]
    const words = link?.type === 'link' ? link.children[0] : undefined
    if (link?.type === 'link' && words?.type === 'text' && link.url.endsWith(words.value)) {
      within.children = within.children.with(at, words)
      return
    }
    within = last
  }
}

/** Marks what comes after the text has become too much. */
function withinRoom(blocks: readonly Block[], room: number): readonly Block[] {
  let left = room
  return blocks.map((block) => {
    left -= block.weight
    const plain = left < 0 && block.weight > 0
    return plain === block.plain ? block : { ...block, plain }
  })
}

/** `Heading` looks through the page for each id that is taken, so it does not get a hundred of one. */
const SAME_WORDS = 20

/** With a prefix every heading gets its id here. Without one `Heading` finds it, on the whole page. */
function withIds(blocks: readonly Block[], prefix: string | undefined): readonly Block[] {
  const taken = new Set<string>()
  const counts = new Map<string, number>()
  return blocks.map((block) => {
    if (block.headings.size === 0) return block
    const ids = new Map<MarkdownNode, string>()
    for (const [heading, slug] of block.headings) {
      let n = (counts.get(slug) ?? 0) + 1
      const idOf = () => `${prefix ?? ''}${slug}${n > 1 ? `-${n}` : ''}`
      while (taken.has(idOf())) n += 1
      counts.set(slug, n)
      taken.add(idOf())
      if (prefix !== undefined || n > SAME_WORDS) ids.set(heading, idOf())
    }
    const same = [...ids].every(([heading, id]) => block.ids?.get(heading) === id)
    return same ? block : { ...block, ids }
  })
}

function notesOf(blocks: readonly Block[]): NoteEntry[] {
  const written = new Map<string, NoteEntry>()
  for (const block of blocks)
    for (const note of block.notes)
      if (!written.has(note.identifier))
        written.set(note.identifier, { label: note.identifier, note, block })
  const entries = new Map<string, NoteEntry>()
  const point = (label: string) => {
    if (!entries.has(label))
      entries.set(label, written.get(label) ?? { label, note: undefined, block: undefined })
  }
  for (const block of blocks) if (!block.plain) block.marks.forEach(point)
  // A note may point at another one. The map grows while this goes through it.
  for (const { note, block } of entries.values())
    if (note && !block?.plain) marksIn(note.children).forEach(point)
  return [...entries.values()]
}
