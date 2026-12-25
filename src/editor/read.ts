import type { Mark, Node, Schema } from 'prosemirror-model'
import { isMath } from '../markdown/math'
import { type Block, type MarkdownNode, Reader } from '../markdown/parse'
import { ALERT_KINDS } from './schema'

/** YAML at the start of a file is not Markdown, and would be read as a rule and a heading. */
const FRONT = /^---\r?\n(?!\r?\n)[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/

interface From {
  schema: Schema
  block: Block
}

const sliceOf = (node: MarkdownNode, { block }: From) =>
  block.source.slice(node.position?.start.offset ?? 0, node.position?.end.offset)

const node = (
  schema: Schema,
  name: string,
  attrs: Record<string, unknown> | null = null,
  content: Node[] = [],
) => {
  const type = schema.nodes[name]
  if (!type) throw new RangeError(name)
  return type.createChecked(attrs, content)
}

const rawBlock = (schema: Schema, source: string) =>
  node(schema, 'raw_block', null, source ? [schema.text(source)] : [])

/** Of a text in more lines than one, the marks of the quote around it are not a part. */
const unquoted = (source: string) => source.replace(/\n[ \t]*(?:>[ \t]?)+/g, '\n')

function inline(nodes: readonly MarkdownNode[], from: From, marks: readonly Mark[] = []): Node[] {
  const { schema, block } = from
  const marked = (name: string, attrs?: Record<string, unknown>) => {
    const mark = schema.marks[name]?.create(attrs)
    return mark ? mark.addToSet(marks) : marks
  }
  const words = (value: string, with_ = marks) => (value ? [schema.text(value, with_)] : [])
  const raw = (source: string) => [
    node(schema, 'raw_inline', { source: unquoted(source) }).mark(marks),
  ]
  const picture = (url: string, alt: string, title: string) => [
    node(schema, 'image', { src: url, alt, title }).mark(marks),
  ]
  const target = (label: string) => {
    const found = block.targets.get(label)
    return typeof found === 'object' ? found : undefined
  }

  return nodes.flatMap((each): Node[] => {
    switch (each.type) {
      case 'text':
        // A line that ends in the source is a space on the page.
        return words(each.value.replace(/\n/g, ' '))
      case 'break':
        return [node(schema, 'hard_break').mark(marks)]
      case 'strong':
        return inline(each.children, from, marked('strong'))
      case 'emphasis':
        return inline(each.children, from, marked('em'))
      case 'delete':
        return inline(each.children, from, marked('strike'))
      case 'inlineCode': {
        const source = sliceOf(each, from)
        return isMath(block.source, each.position?.start.offset)
          ? raw(source)
          : words(each.value.replace(/\n/g, ' '), marked('code'))
      }
      case 'link':
        return inline(
          each.children,
          from,
          marked('link', { href: each.url, title: each.title ?? '' }),
        )
      case 'linkReference': {
        const to = target(each.identifier)
        return to
          ? inline(each.children, from, marked('link', { href: to.url, title: to.title ?? '' }))
          : raw(sliceOf(each, from))
      }
      case 'image':
        return picture(each.url, each.alt ?? '', each.title ?? '')
      case 'imageReference': {
        const to = target(each.identifier)
        return to ? picture(to.url, each.alt ?? '', to.title ?? '') : raw(sliceOf(each, from))
      }
      default:
        return raw(sliceOf(each, from))
    }
  })
}

function blocks(nodes: readonly MarkdownNode[], from: From): Node[] {
  return nodes.flatMap((each) => blockOf(each, from))
}

const filled = (schema: Schema, content: Node[]) =>
  content.length > 0 ? content : [node(schema, 'paragraph')]

function blockOf(each: MarkdownNode, from: From): Node[] {
  const { schema, block } = from
  // Without a position it is a text that was too deep to read.
  if (!each.position && !('children' in each)) return []
  switch (each.type) {
    case 'paragraph':
      if (!each.position) return [rawBlock(schema, block.own.trimEnd())]
      return [node(schema, 'paragraph', null, inline(each.children, from))]
    case 'heading':
      return [node(schema, 'heading', { level: each.depth }, inline(each.children, from))]
    case 'thematicBreak':
      return [node(schema, 'horizontal_rule')]
    case 'code': {
      const source = sliceOf(each, from)
      if (isMath(block.source, each.position?.start.offset))
        return [rawBlock(schema, unquoted(source))]
      return [
        node(
          schema,
          'code_block',
          { lang: each.lang ?? '', meta: each.meta ?? '' },
          each.value ? [schema.text(each.value)] : [],
        ),
      ]
    }
    case 'blockquote': {
      const [first, ...others] = each.children
      const mark = first?.type === 'paragraph' ? first.children[0] : undefined
      if (first?.type === 'paragraph' && mark?.type === 'text') {
        const [all, name = ''] = /^\[!([a-z]+)\][ \t]*(?:\n|$)/i.exec(mark.value) ?? []
        const kind = ALERT_KINDS.find((one) => one === name.toLowerCase())
        const alone = !all?.endsWith('\n') && first.children.length > 1
        if (all !== undefined && kind && !alone) {
          const rest = mark.value.slice(all.length)
          const words = [...(rest ? [{ ...mark, value: rest }] : []), ...first.children.slice(1)]
          const body = words.length > 0 ? [{ ...first, children: words }, ...others] : others
          return [node(schema, 'blockquote', { alert: kind }, filled(schema, blocks(body, from)))]
        }
      }
      return [node(schema, 'blockquote', null, filled(schema, blocks(each.children, from)))]
    }
    case 'list': {
      const items = each.children.map((item) =>
        node(
          schema,
          'list_item',
          { checked: item.checked ?? null },
          filled(schema, blocks(item.children, from)),
        ),
      )
      const tight = !(each.spread || each.children.some((item) => item.spread))
      return [
        each.ordered
          ? node(schema, 'ordered_list', { tight, order: each.start ?? 1 }, items)
          : node(schema, 'bullet_list', { tight }, items),
      ]
    }
    case 'table': {
      const width = each.children[0]?.children.length ?? 0
      const rows = each.children.map((row, at) =>
        node(
          schema,
          'table_row',
          null,
          // A row may have fewer cells than the first one, or more. Those are kept.
          Array.from({ length: Math.max(width, row.children.length) }, (_, column) =>
            node(
              schema,
              at === 0 ? 'table_header' : 'table_cell',
              { align: each.align?.[column] ?? null },
              inline(row.children[column]?.children ?? [], from),
            ),
          ),
        ),
      )
      return [node(schema, 'table', null, rows)]
    }
    default:
      return [rawBlock(schema, unquoted(sliceOf(each, from)))]
  }
}

/** A document from a Markdown text, read by the parser of `Markdown`. */
export function readMarkdown(schema: Schema, text: string): Node {
  const [front = ''] = FRONT.exec(text) ?? []
  const parsed = new Reader().read(text.slice(front.length), {
    streaming: false,
    backslashMath: false,
    dropHtml: false,
    idPrefix: undefined,
  })
  const content: Node[] = front ? [rawBlock(schema, front.trimEnd())] : []
  let goesOn = false
  for (const block of parsed.blocks) {
    const read = blockOf(block.node, { schema, block })
    const last = content.at(-1)
    const [first] = read
    // The parser gives a long list in two parts.
    if (goesOn && last && first?.type === last.type)
      content[content.length - 1] = last.copy(last.content.append(first.content))
    else content.push(...read)
    goesOn = block.goesOn
  }
  return node(schema, 'doc', null, filled(schema, content))
}
