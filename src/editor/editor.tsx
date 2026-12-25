import { redo, undo } from 'prosemirror-history'
import { type Command, type EditorState, Selection, TextSelection } from 'prosemirror-state'
import {
  addColumnAfter,
  addRowAfter,
  deleteColumn,
  deleteRow,
  deleteTable,
} from 'prosemirror-tables'
import { EditorView } from 'prosemirror-view'
import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import { useReset } from '../field/use-reset'
import { Markdown } from '../markdown'
import { safeLink } from '../markdown/address'
import type { MarkdownImages } from '../markdown/draw'
import { Menu, type MenuItem } from '../menu'
import { Prose } from '../prose'
import { Toolbar, ToolbarButton, ToolbarGroup, ToolbarToggle } from '../toolbar'
import { Wire } from '../wire'
import { type BlockName, blockAt, hasMark, type MarkName, setBlock, toggle } from './commands'
import { plugins } from './plugins'
import { type EditorSchema, makeSchema } from './schema'
import { ownSlice, remember, sliceOfText, stateOf, taskItem, textOf } from './view'
import { type EditorLabels, WORDS } from './words'
import { writer } from './write'
import '../field/field.css'
import './editor.css'

export interface EditorProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'defaultValue' | 'onChange'> {
  /** Names the box. */
  label: ReactNode
  description?: ReactNode
  /** The text, in Markdown. It is written anew only after an edit. */
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?: ((value: string) => void) | undefined
  /** A message that says what is wrong. */
  error?: string | undefined
  /** With it the text is sent with a form. */
  name?: string | undefined
  /** The id of a form elsewhere on the page. */
  form?: string | undefined
  disabled?: boolean | undefined
  /** The text can be read, selected and copied, and is still sent with a form. */
  readOnly?: boolean | undefined
  /** Which pictures load, as for `Markdown`. */
  images?: MarkdownImages | undefined
  /**
   * Takes a picture that was dropped, pasted or picked, and gives the address it can be loaded
   * from. Without it no pictures can be added.
   */
  onPictureAdd?: ((file: File) => string | PromiseLike<string>) | undefined
  labels?: Partial<EditorLabels> | undefined
}

const WIRE = { sag: 4, every: 70, still: true } as const
const BUSY = { sag: 4, every: 70 } as const

const MARKS = [
  ['strong', 'bold', 'B'],
  ['em', 'italic', 'I'],
  ['strike', 'strike', 'S'],
  ['code', 'code', '<>'],
] as const

const BLOCKS = [
  ['text', 'text'],
  ['heading1', 'heading1'],
  ['heading2', 'heading2'],
  ['heading3', 'heading3'],
  ['bullet', 'bullet'],
  ['ordered', 'ordered'],
  ['task', 'task'],
  ['quote', 'quote'],
  ['code', 'codeBlock'],
  ['table', 'table'],
  ['rule', 'rule'],
] as const satisfies readonly (readonly [BlockName, keyof EditorLabels])[]

/** `/he` in a paragraph of its own asks for a block. */
function slashAt(state: EditorState) {
  const { $from, empty } = state.selection
  const { parent } = $from
  if (!empty || parent.type.name !== 'paragraph' || $from.parentOffset !== parent.content.size)
    return undefined
  const found = /^\/([\p{L}\p{N}]{0,20}(?: \d)?)$/u.exec(parent.textContent)
  return found ? { from: $from.start(), query: (found[1] ?? '').toLowerCase() } : undefined
}

/** What the controls show of the text. Nothing else makes them draw again. */
function shownBy(state: EditorState) {
  const slash = slashAt(state)
  return {
    marks: MARKS.filter(([name]) => hasMark(state, name)).map(([name]) => name as string),
    isLink: hasMark(state, 'link'),
    block: blockAt(state),
    selected: !state.selection.empty && state.selection instanceof TextSelection,
    from: state.selection.from,
    to: state.selection.to,
    slash: slash?.from,
    query: slash?.query ?? '',
    canUndo: undo(state),
    canRedo: redo(state),
  }
}
type Shown = ReturnType<typeof shownBy>

const same = (a: Shown, b: Shown) =>
  (Object.keys(a) as (keyof Shown)[]).every((key) =>
    key === 'marks' ? a.marks.join() === b.marks.join() : a[key] === b[key],
  )

const NOTHING: Shown = {
  marks: [],
  isLink: false,
  block: 'text',
  selected: false,
  from: 0,
  to: 0,
  slash: undefined,
  query: '',
  canUndo: false,
  canRedo: false,
}

/** The whole of the link around the cursor, or the selection. */
function linkRange(state: EditorState) {
  const { from, to, empty, $from } = state.selection
  if (!empty) return { from, to }
  const type = state.schema.marks.link
  let found = { from, to }
  let run: { from: number; to: number } | undefined
  $from.parent.forEach((child, offset) => {
    const at = $from.start() + offset
    if (type?.isInSet(child.marks)) {
      run =
        run?.to === at
          ? { from: run.from, to: at + child.nodeSize }
          : { from: at, to: at + child.nodeSize }
      if (run.from <= from && run.to >= from) found = run
    }
  })
  return found
}

/**
 * Writing with formatting, which gives Markdown. It looks as `Markdown` will show the text, and on a
 * server it is that.
 */
export function Editor({
  label,
  description,
  value,
  defaultValue,
  onValueChange,
  error,
  name,
  form,
  disabled = false,
  readOnly = false,
  images = 'own',
  onPictureAdd,
  labels,
  className,
  'aria-describedby': describedBy,
  onFocus,
  onBlur,
  ...rest
}: EditorProps) {
  const id = useId()
  const words = { ...WORDS, ...labels }
  const [first] = useState(value ?? defaultValue ?? '')
  const [ready, setReady] = useState(false)
  const [shown, setShown] = useState(NOTHING)
  const [focused, setFocused] = useState(false)
  const [linking, setLinking] = useState<string>()
  const [problem, setProblem] = useState<string>()
  const [adding, setAdding] = useState(0)
  /** The block picked in the list of `/`, for what was typed when it was picked. */
  const [chosen, setChosen] = useState({ query: '', at: 0 })
  const [dismissed, setDismissed] = useState<number>()
  const [place, setPlace] = useState<{ x: number; y: number; share: number }>()
  const root = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const hidden = useRef<HTMLTextAreaElement>(null)
  const files = useRef<HTMLInputElement>(null)
  const held = useRef<{ view: EditorView; schema: EditorSchema; fresh: (text: string) => void }>(
    null,
  )
  const text = useRef(first)
  /** What the page was told and has not given back yet, the oldest first. */
  const told = useRef<string[]>([])
  /** Where pictures that are still on their way will go. */
  const [spots] = useState(() => new Set<{ pos: number }>())
  const editable = !disabled && !readOnly

  const run = (command: Command) => {
    const view = held.current?.view
    if (!view || !editable) return
    command(view.state, view.dispatch, view)
    view.focus()
  }

  const addPictures = async (list: readonly File[], at: number) => {
    for (const file of list) {
      if (!onPictureAdd) return
      const spot = { pos: at }
      spots.add(spot)
      setAdding((count) => count + 1)
      setProblem(undefined)
      let src: string | undefined
      try {
        src = safeLink(await onPictureAdd(file))
      } catch {
        // Said below.
      }
      const now = held.current
      // The text has been replaced, or the editor is gone.
      if (!spots.delete(spot) || !now) continue
      setAdding((count) => count - 1)
      const picture = src ? now.schema.nodes.image.create({ src, alt: file.name }) : undefined
      if (!picture) setProblem(words.pictureFailed)
      else now.view.dispatch(now.view.state.tr.replaceRangeWith(spot.pos, spot.pos, picture))
    }
  }

  const matching = BLOCKS.filter(([, key]) => words[key].toLowerCase().includes(shown.query))
  const listed = editable && focused && shown.slash !== undefined && shown.slash !== dismissed
  const picked = chosen.query === shown.query ? chosen.at : 0
  const active = Math.min(picked, matching.length - 1)
  const pick = (at: number) => setChosen({ query: shown.query, at })

  const choose = (block: BlockName) => {
    const view = held.current?.view
    const slash = view && slashAt(view.state)
    if (!view || !slash) return
    view.dispatch(view.state.tr.delete(slash.from, view.state.selection.from))
    const schema = held.current?.schema
    if (schema && block !== 'text') run(setBlock(schema, block))
  }

  const openLink = () => {
    const view = held.current?.view
    if (!view || !editable) return
    const { from, to } = linkRange(view.state)
    let href = ''
    view.state.doc.nodesBetween(from, Math.max(to, from + 1), (node) => {
      href ||= node.marks.find((mark) => mark.type.name === 'link')?.attrs.href ?? ''
    })
    setProblem(undefined)
    setLinking(href)
  }

  const closeLink = () => {
    setLinking(undefined)
    held.current?.view.focus()
  }

  const applyLink = (address: string | undefined) => {
    const now = held.current
    if (!now) return
    const { view, schema } = now
    const type = schema.marks.link
    const { from, to } = linkRange(view.state)
    if (address === undefined) view.dispatch(view.state.tr.removeMark(from, to, type))
    else {
      const href = safeLink(address)
      if (!href) {
        setProblem(words.badAddress)
        return
      }
      const mark = type.create({ href })
      view.dispatch(
        from === to
          ? view.state.tr.replaceSelectionWith(schema.text(href, [mark]), false)
          : view.state.tr.removeMark(from, to, type).addMark(from, to, mark),
      )
    }
    setProblem(undefined)
    closeLink()
  }

  const keys = (event: KeyboardEvent) => {
    if (!listed || event.isComposing || event.keyCode === 229) return false
    if (event.ctrlKey || event.metaKey || event.altKey) return false
    if (event.key === 'Escape') setDismissed(shown.slash)
    else if (matching.length === 0) return false
    else if (event.key === 'ArrowDown') pick((active + 1) % matching.length)
    else if (event.key === 'ArrowUp') pick((active + matching.length - 1) % matching.length)
    else if (event.key === 'Enter' || event.key === 'Tab') {
      const found = matching[active]
      if (found) choose(found[0])
    } else return false
    return true
  }

  const messageIds = [
    describedBy,
    error && !disabled ? `${id}-error` : description ? `${id}-description` : undefined,
    editable ? `${id}-keys` : undefined,
  ]
    .filter(Boolean)
    .join(' ')

  const attributes = (): Record<string, string> => ({
    role: 'textbox',
    'aria-multiline': 'true',
    'aria-labelledby': `${id}-label`,
    ...(messageIds && { 'aria-describedby': messageIds }),
    ...(error && !disabled && { 'aria-invalid': 'true' }),
    ...(readOnly && { 'aria-readonly': 'true' }),
    ...(disabled ? { 'aria-disabled': 'true' } : { tabindex: '0' }),
    ...(listed && {
      'aria-controls': `${id}-blocks`,
      ...(matching.length > 0 && { 'aria-activedescendant': `${id}-block-${active}` }),
    }),
  })

  // The view lives longer than a render, and asks for what is true now.
  const latest = useRef({
    images,
    words,
    editable,
    attributes,
    keys,
    openLink,
    addPictures,
    onValueChange,
    value,
  })
  useLayoutEffect(() => {
    latest.current = {
      images,
      words,
      editable,
      attributes,
      keys,
      openLink,
      addPictures,
      onValueChange,
      value,
    }
  })

  useLayoutEffect(() => {
    const mount = content.current
    if (!mount) return
    const schema = makeSchema(
      () => latest.current.images,
      (kind) => latest.current.words[kind],
    )
    const write = writer()
    const extensions = plugins(schema, () => latest.current.openLink())
    const keep = (next: string) => {
      text.current = next
      if (hidden.current) hidden.current.value = next
    }
    const picturesOf = (data: DataTransfer | null) =>
      [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'))
    let own: ReturnType<typeof ownSlice>
    const view: EditorView = new EditorView(
      { mount },
      {
        state: stateOf(schema, text.current, extensions),
        editable: () => latest.current.editable,
        attributes: () => latest.current.attributes(),
        nodeViews: { list_item: taskItem(() => latest.current.words.done) },
        clipboardTextSerializer: (slice) => remember(slice, textOf(slice, schema, write)),
        handleDOMEvents: {
          paste: (_, event) => {
            own = ownSlice(event.clipboardData, schema)
            return false
          },
        },
        transformPasted: (slice) => {
          const kept = own
          own = undefined
          // Into code only the words go.
          return kept && !view.state.selection.$from.parent.type.spec.code ? kept : slice
        },
        clipboardTextParser: (pasted, _, plain) => sliceOfText(schema, pasted, plain),
        handleKeyDown: (_, event) => latest.current.keys(event),
        handlePaste: (_, event) => {
          const pictures = picturesOf(event.clipboardData)
          if (pictures.length === 0 || !latest.current.editable) return false
          void latest.current.addPictures(pictures, view.state.selection.from)
          return true
        },
        handleDrop: (_, event) => {
          const data = event.dataTransfer
          if (!data?.files.length) return false
          const at = view.posAtCoords({ left: event.clientX, top: event.clientY })
          if (latest.current.editable)
            void latest.current.addPictures(picturesOf(data), at?.pos ?? view.state.selection.from)
          // The browser would leave the page for the file.
          event.preventDefault()
          return true
        },
        dispatchTransaction: (tr) => {
          const state = view.state.apply(tr)
          view.updateState(state)
          for (const spot of spots) spot.pos = tr.mapping.map(spot.pos)
          if (tr.docChanged) {
            const next = write(state.doc)
            if (next !== text.current) {
              keep(next)
              if (latest.current.value !== undefined) {
                told.current.push(next)
                // A page that never gives them back would otherwise keep every text.
                if (told.current.length > 100) told.current.shift()
              }
              latest.current.onValueChange?.(next)
            }
          }
          const now = shownBy(state)
          setShown((old) => (same(old, now) ? old : now))
        },
      },
    )
    const fresh = (next: string) => {
      keep(next)
      spots.clear()
      setAdding(0)
      const state = stateOf(schema, next, extensions)
      const at = Math.min(view.state.selection.from, state.doc.content.size)
      view.updateState(state.apply(state.tr.setSelection(Selection.near(state.doc.resolve(at)))))
      setShown(shownBy(view.state))
    }
    held.current = { view, schema, fresh }
    keep(text.current)
    setShown(shownBy(view.state))
    setReady(true)
    return () => {
      held.current = null
      spots.clear()
      view.destroy()
    }
  }, [spots])

  useLayoutEffect(() => {
    if (value === undefined) return
    // An answer that comes late must not take back what was typed since.
    const at = told.current.indexOf(value)
    if (at >= 0) told.current.splice(0, at + 1)
    else if (value !== text.current) {
      told.current = []
      held.current?.fresh(value)
    }
  }, [value])

  // What the view asks of this render, such as whether it can be written in.
  useLayoutEffect(() => {
    held.current?.view.setProps({})
  })

  useReset(root, () => {
    setLinking(undefined)
    setProblem(undefined)
    // The form puts its own start into the hidden box after this.
    setTimeout(() => {
      const { value: kept, onValueChange: tell } = latest.current
      const next = kept ?? defaultValue ?? ''
      const changed = next !== text.current
      told.current = []
      held.current?.fresh(next)
      if (changed && kept === undefined) tell?.(next)
    })
  })

  const hasBubble = editable && focused && shown.selected && linking === undefined
  const floats = hasBubble || listed
  useLayoutEffect(() => {
    const view = held.current?.view
    const outer = box.current
    if (!view || !outer || !floats) {
      setPlace(undefined)
      return
    }
    try {
      const start = view.coordsAtPos(shown.from)
      const end = view.coordsAtPos(shown.to)
      const frame = outer.getBoundingClientRect()
      // Below the selection: above it a phone has its own menu.
      const x = Math.max(0, start.left - frame.left)
      // It moves back by as much of its own width as it stands along, so it never leaves the box.
      setPlace({ x, y: end.bottom - frame.top + 4, share: Math.min(1, x / (frame.width || 1)) })
    } catch {
      setPlace(undefined)
    }
  }, [floats, shown.from, shown.to])

  useEffect(() => {
    if (shown.slash !== undefined) return
    setDismissed(undefined)
    setChosen({ query: '', at: 0 })
  }, [shown.slash])

  const schema = () => held.current?.schema
  const block =
    (name: BlockName): Command =>
    (state, dispatch, view) => {
      const made = schema()
      return made ? setBlock(made, name)(state, dispatch, view) : false
    }
  const items: MenuItem[] = BLOCKS.map(([name, key]) => ({
    label: words[key],
    onSelect: () => run(block(name)),
  }))
  if (onPictureAdd) items.push({ label: words.picture, onSelect: () => files.current?.click() })
  if (shown.block === 'table')
    items.push(
      { separator: true },
      { label: words.rowAfter, onSelect: () => run(addRowAfter) },
      { label: words.columnAfter, onSelect: () => run(addColumnAfter) },
      { label: words.deleteRow, onSelect: () => run(deleteRow) },
      { label: words.deleteColumn, onSelect: () => run(deleteColumn) },
      { label: words.deleteTable, onSelect: () => run(deleteTable) },
    )
  const blockName = words[BLOCKS.find(([name]) => name === shown.block)?.[1] ?? 'text']
  const mark = (name: MarkName) => {
    const made = schema()
    if (made) run(toggle(made, name))
  }
  const controls = (inBubble: boolean) => (
    <>
      {MARKS.map(([name, key, sign]) => (
        <ToolbarToggle
          key={name}
          className={`dz-editor-mark-${name}`}
          aria-label={words[key]}
          title={words[key]}
          pressed={shown.marks.includes(name)}
          onPressedChange={() => mark(name)}
          disabled={!editable}
          {...(inBubble && { tabIndex: -1 })}
        >
          {sign}
        </ToolbarToggle>
      ))}
      <ToolbarToggle
        pressed={shown.isLink}
        onPressedChange={openLink}
        disabled={!editable}
        {...(inBubble && { tabIndex: -1 })}
      >
        {words.link}
      </ToolbarToggle>
    </>
  )
  const message = disabled ? undefined : error || undefined
  const keepSelection = (event: { preventDefault: () => void }) => event.preventDefault()

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only watches where the focus is
    <div
      {...rest}
      ref={root}
      className={className ? `dz-field dz-editor ${className}` : 'dz-field dz-editor'}
      data-disabled={disabled ? '' : undefined}
      data-readonly={readOnly ? '' : undefined}
      onFocus={(event) => {
        onFocus?.(event)
        setFocused(true)
      }}
      onBlur={(event) => {
        onBlur?.(event)
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
    >
      <div className="dz-field-head">
        {/** biome-ignore lint/a11y/noStaticElementInteractions: a press on a label, as for an input */}
        {/** biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard reaches the box itself */}
        <div
          id={`${id}-label`}
          className="dz-field-label"
          onClick={() => held.current?.view.focus()}
        >
          {label}
        </div>
      </div>
      {readOnly ? null : (
        <Toolbar label={words.toolbar} className="dz-editor-toolbar" onMouseDown={keepSelection}>
          <ToolbarGroup>
            <Menu
              trigger={
                <ToolbarButton disabled={!editable} aria-label={`${words.style}: ${blockName}`}>
                  {blockName}
                </ToolbarButton>
              }
              items={items}
              finalFocus={content}
            />
            {controls(false)}
          </ToolbarGroup>
          <ToolbarGroup>
            <ToolbarButton disabled={!editable || !shown.canUndo} onClick={() => run(undo)}>
              {words.undo}
            </ToolbarButton>
            <ToolbarButton disabled={!editable || !shown.canRedo} onClick={() => run(redo)}>
              {words.redo}
            </ToolbarButton>
          </ToolbarGroup>
        </Toolbar>
      )}
      {linking !== undefined && editable ? (
        <div className="dz-editor-link">
          <input
            className="dz-field-input"
            aria-label={words.address}
            placeholder={words.address}
            inputMode="url"
            // biome-ignore lint/a11y/noAutofocus: the person has just asked for it
            autoFocus
            value={linking}
            onChange={(event) => setLinking(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return
              if (event.key === 'Enter') applyLink(linking)
              else if (event.key === 'Escape') closeLink()
              else return
              event.preventDefault()
              event.stopPropagation()
            }}
          />
          <Button variant="quiet" size="small" onClick={() => applyLink(linking)}>
            {words.apply}
          </Button>
          {shown.isLink ? (
            <Button variant="quiet" size="small" onClick={() => applyLink(undefined)}>
              {words.remove}
            </Button>
          ) : null}
          <Button variant="quiet" size="small" onClick={closeLink}>
            {words.close}
          </Button>
        </div>
      ) : null}
      <div ref={box} className="dz-editor-box">
        <Prose className="dz-editor-wrap" hidden={!ready}>
          <div ref={content} className="dz-editor-content" />
        </Prose>
        {ready ? null : (
          <Markdown className="dz-editor-still" images={images}>
            {value ?? first}
          </Markdown>
        )}
        {place && hasBubble ? (
          <div
            className="dz-editor-bubble"
            aria-hidden="true"
            style={{ left: place.x, top: place.y, translate: `${-100 * place.share}%` }}
          >
            <Toolbar label={words.toolbar} onMouseDown={keepSelection}>
              {controls(true)}
            </Toolbar>
          </div>
        ) : null}
        {listed ? (
          <div
            id={`${id}-blocks`}
            role="listbox"
            aria-label={words.blocks}
            className="dz-editor-blocks"
            style={place && { top: place.y }}
          >
            {matching.map(([name, key], at) => (
              // biome-ignore lint/a11y/useKeyWithClickEvents: the keys are those of the text
              <div
                key={name}
                id={`${id}-block-${at}`}
                role="option"
                tabIndex={-1}
                aria-selected={at === active}
                onMouseDown={keepSelection}
                onClick={() => choose(name)}
              >
                {words[key]}
                {at === active ? <Wire signal="lit" options={WIRE} /> : null}
              </div>
            ))}
            {matching.length === 0 ? <div className="dz-editor-none">{words.noBlocks}</div> : null}
          </div>
        ) : null}
      </div>
      <Wire
        className="dz-field-wire"
        signal={message || problem ? 'strained' : adding > 0 ? 'busy' : focused ? 'lit' : 'idle'}
        options={adding > 0 ? BUSY : WIRE}
      />
      <div className="dz-field-messages">
        {description ? (
          <div
            id={`${id}-description`}
            className="dz-field-description"
            data-replaced={message || problem || adding > 0 ? '' : undefined}
          >
            {description}
          </div>
        ) : null}
        <div aria-live="polite">
          {message || problem ? (
            <div id={`${id}-error`} className="dz-field-error">
              {message ?? problem}
            </div>
          ) : adding > 0 ? (
            <div className="dz-field-description">{words.addingPicture}</div>
          ) : null}
        </div>
      </div>
      {editable ? (
        <span id={`${id}-keys`} className="dz-hidden">
          {words.leave}
        </span>
      ) : null}
      <textarea
        ref={hidden}
        hidden
        readOnly
        name={name}
        form={form}
        disabled={disabled}
        defaultValue={first}
      />
      {onPictureAdd ? (
        <input
          ref={files}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const view = held.current?.view
            if (view) void addPictures([...(event.target.files ?? [])], view.state.selection.from)
            event.target.value = ''
          }}
        />
      ) : null}
    </div>
  )
}
