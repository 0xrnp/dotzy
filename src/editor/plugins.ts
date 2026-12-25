import {
  baseKeymap,
  chainCommands,
  exitCode,
  newlineInCode,
  toggleMark,
} from 'prosemirror-commands'
import { history, redo, undo } from 'prosemirror-history'
import {
  InputRule,
  inputRules,
  textblockTypeInputRule,
  undoInputRule,
  wrappingInputRule,
} from 'prosemirror-inputrules'
import { keymap } from 'prosemirror-keymap'
import { liftListItem, sinkListItem, splitListItem } from 'prosemirror-schema-list'
import { type Command, Plugin, TextSelection } from 'prosemirror-state'
import { goToNextCell, tableEditing } from 'prosemirror-tables'
import { safeLink } from '../markdown/address'
import { toggle } from './commands'
import type { EditorSchema } from './schema'

/** `**words**` becomes bold words, as soon as the last sign is typed. */
function markRule(schema: EditorSchema, find: RegExp, name: string) {
  return new InputRule(
    find,
    (state, match, from, to) => {
      const [all, before = '', words = ''] = match
      const type = schema.marks[name]
      if (!type) return null
      // The same number of signs on each side. The last one typed is not in the text yet.
      const signs = (all.length - before.length - words.length) / 2
      const start = from + before.length
      const end = start + signs + words.length
      const tr = state.tr.delete(end, to).delete(start, start + signs)
      return tr.addMark(start, start + words.length, type.create()).removeStoredMark(type)
    },
    { inCodeMark: false },
  )
}

function rules(schema: EditorSchema) {
  const { nodes, marks } = schema
  return inputRules({
    rules: [
      textblockTypeInputRule(/^(#{1,6})\s$/, nodes.heading, (match) => ({
        level: match[1]?.length ?? 1,
      })),
      textblockTypeInputRule(/^```([\w+#.-]*)\s$/, nodes.code_block, (match) => ({
        lang: match[1] ?? '',
      })),
      wrappingInputRule(/^\s*>\s$/, nodes.blockquote),
      wrappingInputRule(/^\s*[-+*]\s$/, nodes.bullet_list),
      wrappingInputRule(
        /^(\d{1,9})[.)]\s$/,
        nodes.ordered_list,
        (match) => ({ order: Number(match[1]) }),
        (match, node) => node.childCount + node.attrs.order === Number(match[1]),
      ),
      new InputRule(/^\[([ xX])?\]\s$/, (state, match, from, to) => {
        const { $from } = state.selection
        const item = $from.node(-1)
        if (item?.type !== nodes.list_item || $from.index(-1) !== 0) return null
        return state.tr
          .delete(from, to)
          .setNodeMarkup($from.before(-1), null, { checked: /x/i.test(match[1] ?? '') })
      }),
      new InputRule(/^(?:---|\*\*\*)$/, (state, _, from, to) => {
        const { $from } = state.selection
        if ($from.parent.type !== nodes.paragraph) return null
        const tr = state.tr.delete(from, to)
        const at = tr.mapping.map($from.before())
        tr.insert(at, nodes.horizontal_rule.create())
        return tr
      }),
      markRule(schema, /(^|[^*])\*\*(?!\s)([^*]+)(?<!\s)\*\*$/, 'strong'),
      markRule(schema, /(^|[^*])\*(?![\s*])([^*]+)(?<!\s)\*$/, 'em'),
      markRule(schema, /(^|[^~])~~(?!\s)([^~]+)(?<!\s)~~$/, 'strike'),
      markRule(schema, /(^|[^`])`([^`]+)`$/, 'code'),
      new InputRule(/(^|[^!])\[([^\]]+)\]\(([^()\s]+)\)$/, (state, match, from, to) => {
        const [, before = '', words = '', address = ''] = match
        const href = safeLink(address)
        if (!href) return null
        const start = from + before.length
        return state.tr
          .replaceWith(start, to, schema.text(words, [marks.link.create({ href })]))
          .removeStoredMark(marks.link)
      }),
    ],
  })
}

/** Enter after ``` with no space. */
const fence =
  (schema: EditorSchema): Command =>
  (state, dispatch) => {
    const { $from, empty } = state.selection
    const found = /^```([\w+#.-]*)$/.exec($from.parent.textContent)
    if (!empty || !found || $from.parent.type !== schema.nodes.paragraph) return false
    const tr = state.tr.delete($from.start(), $from.end())
    tr.setBlockType(tr.selection.from, undefined, schema.nodes.code_block, {
      lang: found[1] ?? '',
    })
    dispatch?.(tr)
    return true
  }

/** Enter in an empty last line of code leaves it. */
const leaveCode: Command = (state, dispatch) => {
  const { $head, empty } = state.selection
  const code = $head.parent
  if (!empty || !code.type.spec.code || $head.parentOffset !== code.content.size) return false
  if (!code.textContent.endsWith('\n\n')) return false
  const tr = state.tr.delete($head.pos - 2, $head.pos)
  const paragraph = state.schema.nodes.paragraph
  if (!paragraph) return false
  const after = tr.mapping.map($head.after())
  tr.insert(after, paragraph.create())
  dispatch?.(tr.setSelection(TextSelection.create(tr.doc, after + 1)))
  return true
}

/** A new item of a task list is a task that is not done. */
const nextItem =
  (schema: EditorSchema): Command =>
  (state, dispatch) => {
    const { $from } = state.selection
    const item = $from.depth > 1 ? $from.node(-1) : undefined
    const attrs = { checked: item?.attrs.checked == null ? null : false }
    return splitListItem(schema.nodes.list_item, attrs)(state, dispatch)
  }

/** Lifts an item that is in another one. At the outermost level Shift and Tab lead out. */
const liftNested =
  (schema: EditorSchema): Command =>
  (state, dispatch) => {
    const { $from } = state.selection
    const item = schema.nodes.list_item
    let items = 0
    for (let depth = $from.depth; depth > 0; depth--) if ($from.node(depth).type === item) items++
    return items > 1 && liftListItem(item)(state, dispatch)
  }

/** After Escape the next Tab is the browser's, so that the keyboard is never held here. */
function wayOut() {
  let leaving = false
  const forget = () => {
    leaving = false
    return false
  }
  return {
    plugin: new Plugin({
      props: {
        handleKeyDown: (_, event) => {
          if (event.key !== 'Tab' && event.key !== 'Shift') leaving = event.key === 'Escape'
          return false
        },
        handleDOMEvents: { blur: forget, mousedown: forget },
      },
    }),
    unless:
      (command: Command): Command =>
      (state, dispatch, view) =>
        !leaving && command(state, dispatch, view),
  }
}

export function plugins(schema: EditorSchema, onLink: () => void): Plugin[] {
  const { nodes } = schema
  const hardBreak = chainCommands(exitCode, (state, dispatch) => {
    if (state.selection.$from.parent.type.spec.code) return newlineInCode(state, dispatch)
    dispatch?.(state.tr.replaceSelectionWith(nodes.hard_break.create()).scrollIntoView())
    return true
  })
  const way = wayOut()
  return [
    way.plugin,
    rules(schema),
    keymap({
      'Mod-z': undo,
      'Shift-Mod-z': redo,
      'Mod-y': redo,
      Backspace: undoInputRule,
      'Mod-b': toggle(schema, 'strong'),
      'Mod-i': toggle(schema, 'em'),
      'Mod-e': toggle(schema, 'code'),
      'Shift-Mod-x': toggleMark(schema.marks.strike),
      'Mod-k': () => {
        onLink()
        return true
      },
      'Shift-Enter': hardBreak,
      'Mod-Enter': hardBreak,
      Enter: chainCommands(fence(schema), leaveCode, nextItem(schema)),
      // Only where they mean something, so that Tab still leads out of the editor.
      Tab: way.unless(chainCommands(goToNextCell(1), sinkListItem(nodes.list_item))),
      'Shift-Tab': way.unless(chainCommands(goToNextCell(-1), liftNested(schema))),
    }),
    keymap(baseKeymap),
    history(),
    tableEditing(),
  ]
}
