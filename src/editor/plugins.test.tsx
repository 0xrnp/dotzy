import { EditorState, TextSelection } from 'prosemirror-state'
import type { EditorView } from 'prosemirror-view'
import { describe, expect, it } from 'vitest'
import { setBlock } from './commands'
import { plugins } from './plugins'
import { makeSchema } from './schema'
import { writer } from './write'

const schema = makeSchema(() => 'own')
const write = writer()

/** An editor without a page: typing and keys go to the plugins as they would from a view. */
function editor() {
  let state = EditorState.create({ schema, plugins: plugins(schema, () => {}) })
  const view = {
    get state() {
      return state
    },
    dispatch: (tr: EditorState['tr']) => {
      state = state.apply(tr)
    },
    composing: false,
    endOfTextblock: () => false,
  } as unknown as EditorView
  const type = (text: string) => {
    for (const sign of text) {
      const { from, to } = state.selection
      const taken = state.plugins.some((plugin) =>
        plugin.props.handleTextInput?.call(plugin, view, from, to, sign, () => state.tr),
      )
      if (!taken) view.dispatch(state.tr.insertText(sign))
    }
  }
  const press = (key: string, shiftKey = false) => {
    const event = new KeyboardEvent('keydown', { key, shiftKey })
    return state.plugins.some((plugin) => plugin.props.handleKeyDown?.call(plugin, view, event))
  }
  return { view, type, press, text: () => write(state.doc) }
}

describe('typed Markdown', () => {
  it.each([
    ['# Title', '# Title'],
    ['### Small', '### Small'],
    ['- one', '- one'],
    ['3. three', '3. three'],
    ['> said', '> said'],
    ['``` x = 1', '```\nx = 1\n```'],
    ['a **bold** word', 'a **bold** word'],
    ['an *em* word', 'an *em* word'],
    ['~~gone~~ now', '~~gone~~ now'],
    ['use `npm` here', 'use `npm` here'],
    ['[docs](/docs) here', '[docs](/docs) here'],
    ['- [x] done', '- [x] done'],
  ])('turns %j into format', (typed, markdown) => {
    const { type, text } = editor()
    type(typed)
    expect(text()).toBe(markdown)
  })

  it('makes no link of an address that can do harm', () => {
    const { type, view } = editor()
    type('[x](javascript:alert`1`)')
    const marks: string[] = []
    view.state.doc.descendants((node) => {
      marks.push(...node.marks.map((mark) => mark.type.name))
    })
    expect(marks).not.toContain('link')
  })
})

describe('keys and blocks', () => {
  it('goes on in a list, and leaves it from an empty item', () => {
    const { type, press, text } = editor()
    type('- one')
    press('Enter')
    type('two')
    press('Enter')
    press('Enter')
    type('after')
    expect(text()).toBe('- one\n- two\n\nafter')
  })

  it('indents an item with Tab, and leaves Tab alone elsewhere', () => {
    const { type, press, text } = editor()
    expect(press('Tab')).toBe(false)
    type('- one')
    press('Enter')
    type('two')
    expect(press('Tab')).toBe(true)
    expect(text()).toBe('- one\n  - two')
  })

  it('opens code from a fence and Enter', () => {
    const { type, press, text } = editor()
    type('```ts')
    press('Enter')
    type('let a')
    expect(text()).toBe('```ts\nlet a\n```')
  })

  it('sets and takes back a kind of block', () => {
    const { view, type, text } = editor()
    type('milk')
    const set = (name: Parameters<typeof setBlock>[1]) =>
      setBlock(schema, name)(view.state, view.dispatch, view)
    set('task')
    expect(text()).toBe('- [ ] milk')
    set('ordered')
    expect(text()).toBe('1. milk')
    set('ordered')
    expect(text()).toBe('milk')
    set('heading2')
    expect(text()).toBe('## milk')
  })

  it('adds a table that can be written', () => {
    const { view, type, press, text } = editor()
    setBlock(schema, 'table')(view.state, view.dispatch, view)
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 4)))
    type('a')
    press('Tab')
    type('b')
    expect(text()).toContain('| a | b |')
  })

  it('puts the cursor in the first cell of a new table', () => {
    const { view, type, text } = editor()
    setBlock(schema, 'table')(view.state, view.dispatch, view)
    type('a')
    expect(text()).toContain('| a |   |')
  })

  it('leaves a flat list with Shift+Tab, and lifts only a nested item', () => {
    const { type, press, text } = editor()
    type('- one')
    expect(press('Tab', true)).toBe(false)
    expect(text()).toBe('- one')
    press('Enter')
    type('two')
    press('Tab')
    expect(press('Tab', true)).toBe(true)
    expect(text()).toBe('- one\n- two')
  })

  it('lets the next Tab after Escape leave the editor', () => {
    const { type, press, text } = editor()
    type('- one')
    press('Enter')
    type('two')
    press('Escape')
    expect(press('Tab')).toBe(false)
    expect(text()).toBe('- one\n- two')
  })
})
