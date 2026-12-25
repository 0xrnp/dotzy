import { lift, setBlockType, toggleMark, wrapIn } from 'prosemirror-commands'
import type { Node } from 'prosemirror-model'
import { liftListItem, wrapInList } from 'prosemirror-schema-list'
import { type Command, type EditorState, TextSelection } from 'prosemirror-state'
import type { EditorSchema } from './schema'

export type BlockName =
  | 'text'
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'bullet'
  | 'ordered'
  | 'task'
  | 'quote'
  | 'code'
  | 'table'
  | 'rule'

export type MarkName = 'strong' | 'em' | 'strike' | 'code'

export function hasMark(state: EditorState, name: string) {
  const type = state.schema.marks[name]
  if (!type) return false
  const { from, to, empty, $from } = state.selection
  return empty
    ? Boolean(type.isInSet(state.storedMarks ?? $from.marks()))
    : state.doc.rangeHasMark(from, to, type)
}

/** The nearest one around the selection. */
export function around(state: EditorState, matches: (node: Node) => boolean) {
  const { $from } = state.selection
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth)
    if (matches(node)) return { node, pos: $from.before(depth), depth }
  }
  return undefined
}

export function blockAt(state: EditorState): BlockName {
  const list = around(state, (node) => node.type.name.endsWith('_list'))
  if (list) {
    const item = around(state, (node) => node.type.name === 'list_item')
    if (item && item.node.attrs.checked !== null) return 'task'
    return list.node.type.name === 'ordered_list' ? 'ordered' : 'bullet'
  }
  const { parent } = state.selection.$from
  if (parent.type.name === 'code_block') return 'code'
  if (parent.type.name === 'heading' && parent.attrs.level <= 3)
    return `heading${parent.attrs.level as 1 | 2 | 3}`
  if (around(state, (node) => node.type.name === 'table')) return 'table'
  return around(state, (node) => node.type.name === 'blockquote') ? 'quote' : 'text'
}

export const toggle = (schema: EditorSchema, name: MarkName) => toggleMark(schema.marks[name])

/** Makes the items around the selection tasks, or ordinary ones again. */
const setTasks =
  (checked: boolean | null): Command =>
  (state, dispatch) => {
    const { from, to } = state.selection
    const tr = state.tr
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type.name === 'list_item' && node.attrs.checked !== checked)
        tr.setNodeMarkup(pos, null, { checked })
    })
    if (!tr.docChanged) return false
    dispatch?.(tr)
    return true
  }

/** A block of this kind at the selection, or an ordinary one again when it is that already. */
export function setBlock(schema: EditorSchema, name: BlockName): Command {
  const { nodes } = schema
  return (state, dispatch, view) => {
    const now = blockAt(state)
    const list = around(state, (node) => node.type.name.endsWith('_list'))
    if (name === 'text' || name === now) {
      if (list) return liftListItem(nodes.list_item)(state, dispatch)
      if (now === 'quote') return lift(state, dispatch)
      return setBlockType(nodes.paragraph)(state, dispatch)
    }
    if (name === 'bullet' || name === 'ordered' || name === 'task') {
      const type = name === 'ordered' ? nodes.ordered_list : nodes.bullet_list
      if (!list) {
        if (!wrapInList(type)(state, dispatch)) return false
      } else if (list.node.type !== type) {
        dispatch?.(state.tr.setNodeMarkup(list.pos, type, { tight: list.node.attrs.tight }))
      }
      const after = view?.state ?? state
      setTasks(name === 'task' ? false : null)(after, dispatch)
      return true
    }
    if (name === 'heading1' || name === 'heading2' || name === 'heading3')
      return setBlockType(nodes.heading, { level: Number(name.slice(-1)) })(state, dispatch)
    if (name === 'code') return setBlockType(nodes.code_block)(state, dispatch)
    if (name === 'quote') return wrapIn(nodes.blockquote)(state, dispatch)
    const made =
      name === 'rule'
        ? nodes.horizontal_rule.create()
        : nodes.table.create(
            null,
            [nodes.table_header, nodes.table_cell].map((cell) =>
              nodes.table_row.create(
                null,
                Array.from({ length: 2 }, () => cell.create()),
              ),
            ),
          )
    const tr = state.tr.replaceSelectionWith(made)
    // There has to be somewhere to go on from what holds no text.
    const after = tr.selection.$to
    if (after.parent.type === nodes.doc || tr.doc.lastChild === made)
      tr.insert(tr.doc.content.size, nodes.paragraph.create())
    // A table is written from its first cell, which is behind the table, its row and itself.
    if (name === 'table')
      tr.doc.descendants((node, pos) => {
        if (node === made) tr.setSelection(TextSelection.create(tr.doc, pos + 3))
      })
    dispatch?.(tr.scrollIntoView())
    return true
  }
}
