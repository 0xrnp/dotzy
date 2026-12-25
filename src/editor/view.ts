import { Fragment, type Node, Slice } from 'prosemirror-model'
import { EditorState, type Plugin } from 'prosemirror-state'
import type { EditorView, NodeViewConstructor } from 'prosemirror-view'
import { readMarkdown } from './read'
import type { EditorSchema } from './schema'
import type { writer } from './write'

export const stateOf = (schema: EditorSchema, text: string, plugins: readonly Plugin[]) =>
  EditorState.create({ doc: readMarkdown(schema, text), plugins })

/** What is copied is Markdown for a place that takes only text. */
export function textOf(slice: Slice, schema: EditorSchema, write: ReturnType<typeof writer>) {
  const { content } = slice
  if (content.firstChild?.type === schema.nodes.code_block && content.childCount === 1)
    return content.firstChild.textContent
  return write(
    content.firstChild?.isInline
      ? Fragment.from(schema.nodes.paragraph.create(null, content))
      : content,
  )
}

/** Pasted text is read as Markdown, or line by line when the person asked for it as it is. */
export function sliceOfText(schema: EditorSchema, text: string, plain: boolean) {
  const line = (words: string) =>
    schema.nodes.paragraph.create(null, words ? schema.text(words) : null)
  // Spaces around words that go into a sentence belong to them, and Markdown would drop them.
  const [, before = '', words = '', after = ''] = /^([ \t]*)([\s\S]*?)([ \t]*)$/.exec(text) ?? []
  let content = plain
    ? Fragment.from(text.split(/\r\n?|\n/).map(line))
    : readMarkdown(schema, words).content
  const { firstChild: first, lastChild: last } = content
  if (!plain && before && first?.type === schema.nodes.paragraph)
    content = content.replaceChild(
      0,
      first.copy(Fragment.from(schema.text(before)).append(first.content)),
    )
  const end = content.lastChild
  if (!plain && after && last && end?.type === schema.nodes.paragraph)
    content = content.replaceChild(
      content.childCount - 1,
      end.copy(end.content.addToEnd(schema.text(after))),
    )
  const open = (node: Node | null) => (node?.type === schema.nodes.paragraph ? 1 : 0)
  return new Slice(content, open(content.firstChild), open(content.lastChild))
}

/** A list item with a box to tick when it is a task. */
export const taskItem =
  (label: () => string): NodeViewConstructor =>
  (first, view: EditorView, getPos) => {
    let node = first
    const dom = document.createElement('li')
    if (node.attrs.checked === null) {
      return {
        dom,
        contentDOM: dom,
        update: (next) => next.type === node.type && next.attrs.checked === null,
      }
    }
    const box = document.createElement('button')
    const inside = document.createElement('div')
    box.type = 'button'
    box.className = 'dz-editor-tick'
    box.contentEditable = 'false'
    box.setAttribute('role', 'checkbox')
    inside.className = 'dz-editor-task'
    const show = () => {
      box.setAttribute('aria-checked', String(node.attrs.checked))
      box.setAttribute('aria-label', label())
      dom.dataset.checked = String(node.attrs.checked)
    }
    show()
    box.addEventListener('mousedown', (event) => event.preventDefault())
    box.addEventListener('click', () => {
      const pos = getPos()
      if (!view.editable || pos === undefined) return
      view.dispatch(view.state.tr.setNodeMarkup(pos, null, { checked: !node.attrs.checked }))
    })
    dom.append(box, inside)
    return {
      dom,
      contentDOM: inside,
      stopEvent: (event) => event.target === box,
      update: (next) => {
        if (next.type !== node.type || next.attrs.checked === null) return false
        node = next
        show()
        return true
      },
    }
  }
