import { type DOMOutputSpec, type Node, Schema } from 'prosemirror-model'
import { tableNodes } from 'prosemirror-tables'
import { safeLink, siteOfPicture } from '../markdown/address'
import type { MarkdownImages } from '../markdown/draw'

export const ALERT_KINDS = ['note', 'tip', 'important', 'warning', 'caution'] as const

/** Whether the editor may ask for a picture, by the same rules as `Markdown`. */
export function mayLoad(url: string, images: MarkdownImages): boolean {
  const address = safeLink(url)
  if (!address) return false
  const site = siteOfPicture(address)
  if (typeof images === 'function') {
    try {
      return images(url)
    } catch {
      return false
    }
  }
  return images === 'all' ? site === 'own' || /^https?:/i.test(address) : site === 'own'
}

/**
 * What can be put back from a clipboard as it was. Anything else that claims to be source is only
 * words, so that a page cannot slip HTML into the text.
 */
export const isKeptSource = (source: string) =>
  /^\[\^[^\]\s]+\]$/.test(source) || /^\$[^$<]+\$$/.test(source)
const isKeptBlock = (source: string) =>
  /^\[\^[^\]\s]+\]:[^<]*$/.test(source) || /^\$\$[^<]*\$\$$/.test(source)

const keptFrom = (accepts: (source: string) => boolean) => (dom: HTMLElement) => {
  const source = dom.textContent ?? ''
  return accepts(source) ? { source } : false
}

const attrsIf = (entries: Record<string, string | number | null | undefined>) =>
  Object.fromEntries(Object.entries(entries).filter(([, value]) => value != null && value !== ''))

const text = (node: Node, tag: string, attrs: Record<string, string> = {}): DOMOutputSpec => [
  tag,
  { dir: 'auto', ...attrs, ...(node.attrs.align && { style: `text-align:${node.attrs.align}` }) },
  0,
]

const table = tableNodes({
  tableGroup: 'block',
  cellContent: 'inline*',
  cellAttributes: {
    align: {
      default: null,
      getFromDOM: (dom) =>
        ['left', 'center', 'right'].find((side) => dom.style.textAlign === side) ?? null,
      setDOMAttr: (value, attrs) => {
        if (typeof value === 'string') attrs.style = `text-align:${value}`
      },
    },
  },
})

export function makeSchema(
  images: () => MarkdownImages,
  titleOf: (kind: (typeof ALERT_KINDS)[number]) => string = (kind) => kind,
) {
  return new Schema({
    nodes: {
      doc: { content: 'block+' },
      paragraph: {
        group: 'block',
        content: 'inline*',
        parseDOM: [{ tag: 'p' }],
        toDOM: (node) => text(node, 'p'),
      },
      heading: {
        group: 'block',
        content: 'inline*',
        attrs: { level: { default: 1, validate: 'number' } },
        defining: true,
        parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({ tag: `h${level}`, attrs: { level } })),
        toDOM: (node) => text(node, `h${Math.min(6, Math.max(1, node.attrs.level))}`),
      },
      blockquote: {
        group: 'block',
        content: 'block+',
        attrs: { alert: { default: null }, title: { default: null } },
        defining: true,
        parseDOM: [{ tag: 'blockquote' }],
        toDOM: (node) => {
          const kind = ALERT_KINDS.find((each) => each === node.attrs.alert)
          return kind
            ? [
                'blockquote',
                { class: 'dz-editor-alert', 'data-kind': kind, 'data-title': titleOf(kind) },
                0,
              ]
            : ['blockquote', 0]
        },
      },
      code_block: {
        group: 'block',
        content: 'text*',
        marks: '',
        code: true,
        defining: true,
        attrs: { lang: { default: '' }, meta: { default: '' } },
        parseDOM: [
          {
            tag: 'pre',
            preserveWhitespace: 'full',
            getAttrs: (dom) => {
              const written = dom.getAttribute('data-lang') ?? dom.querySelector('code')?.className
              return { lang: /(?:^|language-)([\w+#.-]+)$/.exec(written ?? '')?.[1] ?? '' }
            },
          },
        ],
        toDOM: (node) => [
          'pre',
          { class: 'dz-editor-code', dir: 'ltr', ...attrsIf({ 'data-lang': node.attrs.lang }) },
          ['code', 0],
        ],
      },
      /** What the editor does not know, as it was written. */
      raw_block: {
        group: 'block',
        content: 'text*',
        marks: '',
        code: true,
        defining: true,
        parseDOM: [
          {
            tag: 'pre[data-dz-raw]',
            priority: 60,
            preserveWhitespace: 'full',
            getAttrs: (dom) => (isKeptBlock(dom.textContent ?? '') ? null : false),
          },
        ],
        toDOM: () => ['pre', { class: 'dz-editor-raw', 'data-dz-raw': '', dir: 'auto' }, 0],
      },
      horizontal_rule: {
        group: 'block',
        parseDOM: [{ tag: 'hr' }],
        toDOM: () => ['hr'],
      },
      bullet_list: {
        group: 'block',
        content: 'list_item+',
        attrs: { tight: { default: true } },
        parseDOM: [{ tag: 'ul' }],
        toDOM: (node) => ['ul', node.attrs.tight ? {} : { 'data-loose': '' }, 0],
      },
      ordered_list: {
        group: 'block',
        content: 'list_item+',
        attrs: { tight: { default: true }, order: { default: 1, validate: 'number' } },
        parseDOM: [
          {
            tag: 'ol',
            getAttrs: (dom) => ({ order: Number(dom.getAttribute('start') ?? 1) || 1 }),
          },
        ],
        toDOM: (node) => [
          'ol',
          {
            ...(node.attrs.order !== 1 && { start: node.attrs.order }),
            ...(!node.attrs.tight && { 'data-loose': '' }),
          },
          0,
        ],
      },
      list_item: {
        content: 'block+',
        attrs: { checked: { default: null, validate: 'boolean|null' } },
        defining: true,
        parseDOM: [
          {
            tag: 'li',
            getAttrs: (dom) => {
              const box = dom.querySelector(':scope > input[type=checkbox]')
              const kept = dom.getAttribute('data-checked')
              if (kept !== null) return { checked: kept === 'true' }
              return { checked: box ? box.hasAttribute('checked') : null }
            },
          },
        ],
        toDOM: (node) =>
          node.attrs.checked === null
            ? ['li', 0]
            : ['li', { 'data-checked': String(node.attrs.checked) }, 0],
      },
      ...table,
      text: { group: 'inline' },
      image: {
        group: 'inline',
        inline: true,
        draggable: true,
        attrs: { src: {}, alt: { default: '' }, title: { default: '' } },
        parseDOM: [
          {
            tag: 'img[src]',
            getAttrs: (dom) => {
              const src = safeLink(dom.getAttribute('src') ?? '')
              if (!src) return false
              return {
                src,
                alt: dom.getAttribute('alt') ?? '',
                title: dom.getAttribute('title') ?? '',
              }
            },
          },
          {
            tag: 'span[data-dz-picture]',
            getAttrs: (dom) => {
              const src = safeLink(dom.getAttribute('data-dz-picture') ?? '')
              return src ? { src, alt: dom.getAttribute('data-alt') ?? '' } : false
            },
          },
        ],
        toDOM: (node) => {
          const { src, alt, title } = node.attrs
          return mayLoad(src, images())
            ? ['img', { src, alt, ...attrsIf({ title }) }]
            : [
                'span',
                { class: 'dz-editor-picture', 'data-dz-picture': src, 'data-alt': alt },
                alt || src,
              ]
        },
      },
      hard_break: {
        group: 'inline',
        inline: true,
        selectable: false,
        parseDOM: [{ tag: 'br' }],
        toDOM: () => ['br'],
      },
      raw_inline: {
        group: 'inline',
        inline: true,
        atom: true,
        attrs: { source: {} },
        leafText: (node) => node.attrs.source,
        parseDOM: [{ tag: 'code[data-dz-raw]', priority: 60, getAttrs: keptFrom(isKeptSource) }],
        toDOM: (node) => [
          'code',
          { class: 'dz-editor-mark', 'data-dz-raw': '' },
          node.attrs.source,
        ],
      },
    },
    marks: {
      // The order is that of nesting: a link goes around the rest.
      link: {
        attrs: { href: {}, title: { default: '' } },
        inclusive: false,
        parseDOM: [
          {
            tag: 'a[href]',
            getAttrs: (dom) => {
              const href = safeLink(dom.getAttribute('href') ?? '')
              return href ? { href, title: dom.getAttribute('title') ?? '' } : false
            },
          },
        ],
        toDOM: (mark) => {
          const href = safeLink(mark.attrs.href)
          return ['a', { ...attrsIf({ href, title: mark.attrs.title }) }, 0]
        },
      },
      em: {
        parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }],
        toDOM: () => ['em', 0],
      },
      strong: {
        parseDOM: [
          { tag: 'strong' },
          // Google Docs wraps all of a paste in a `b` that is not bold.
          { tag: 'b', getAttrs: (dom) => dom.style.fontWeight !== 'normal' && null },
          { style: 'font-weight', getAttrs: (value) => /^(bold|[6-9]00)$/.test(value) && null },
        ],
        toDOM: () => ['strong', 0],
      },
      strike: {
        parseDOM: [{ tag: 's' }, { tag: 'del' }, { style: 'text-decoration=line-through' }],
        toDOM: () => ['del', 0],
      },
      code: {
        code: true,
        parseDOM: [{ tag: 'code' }],
        toDOM: () => ['code', 0],
      },
    },
  })
}

export type EditorSchema = ReturnType<typeof makeSchema>
