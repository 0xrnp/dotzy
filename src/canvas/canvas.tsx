import {
  type ComponentPropsWithoutRef,
  createContext,
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { useLocale } from '../look/locale'
import { useDotwork } from '../look/provider'
import type { CanvasDirection } from './arrange'
import type { CanvasView } from './geometry'
import { listen } from './gestures'
import { type CanvasLabels, type CanvasLinkText, labelsIn } from './labels'
import type { CanvasRoute } from './route'
import {
  type CanvasLink,
  type CanvasNodeBox,
  type CanvasPlace,
  groupStop,
  linkKeys,
  nodeStop,
  Stage,
  type Stop,
} from './stage'
import './canvas.css'

export interface CanvasNode {
  id: string
  /** Its name, in the drawing and for assistive technology. */
  label: string
  /**
   * Its top left corner, in pixels at life size. A node without a place is given one, and then a
   * person can move it. With a place, it moves when you take the new one from `onNodeMove`.
   */
  x?: number | undefined
  y?: number | undefined
  /** Id of the group it is in. */
  group?: string | undefined
}

export interface CanvasGroup {
  id: string
  label: string
  /** Of its name and area: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

export interface CanvasNodeState {
  selected: boolean
  /** Its controls are next after it in the Tab order. Give them `tabIndex={current ? 0 : -1}`. */
  current: boolean
}

export interface CanvasHandle {
  /** Shows everything. */
  fit: () => void
  zoomTo: (zoom: number) => void
  /** Moves the view to a node, large enough to read, and lights its links. Unfolds its group. */
  reveal: (id: string) => void
  /** Works out the places again, also of nodes that a person moved. */
  arrange: () => void
  /** Where every node is and how large, for example to save it. */
  nodes: () => CanvasNodeBox[]
}

export interface CanvasProps<Node extends CanvasNode = CanvasNode>
  extends Omit<ComponentPropsWithoutRef<'section'>, 'onSelect' | 'color'> {
  /** Names the canvas for assistive technology. */
  label: string
  /** What stands on it. A node without `x` and `y` is given a place. */
  nodes: readonly Node[]
  /** What leads from one node to another, by their ids. */
  links?: readonly CanvasLink[] | undefined
  /** One without nodes is left out. */
  groups?: readonly CanvasGroup[] | undefined
  /** What a node looks like. Mark an element with `data-dw-port="name"` to join links to it. */
  renderNode?: ((node: NoInfer<Node>, state: CanvasNodeState) => ReactNode) | undefined
  /** What lies over the canvas, such as `CanvasControls` and `CanvasMinimap`. */
  children?: ReactNode
  /** The colour of every link without its own. Damage keeps the colour of damage. */
  color?: Tone | undefined
  /** How links run: `square` goes around the nodes, `curve` goes the short way. */
  route?: CanvasRoute | undefined
  /**
   * Where links lead when the canvas arranges its nodes. Left out, it is `right`, and `down` in a
   * window that is higher than wide.
   */
  direction?: CanvasDirection | undefined
  /** Ids of the chosen nodes. Their links stay lit. */
  selected?: readonly string[] | undefined
  defaultSelected?: readonly string[] | undefined
  /** Called with the ids of all chosen nodes. */
  onSelect?: ((ids: readonly string[]) => void) | undefined
  /** Ids of the nodes that stand out while all others step back, such as search results. */
  highlighted?: readonly string[] | undefined
  /** Ids of the groups that are folded into their name. */
  folded?: readonly string[] | undefined
  defaultFolded?: readonly string[] | undefined
  onFoldedChange?: ((ids: readonly string[]) => void) | undefined
  /** Called once when nodes are let go, with all that moved. */
  onNodeMove?: ((places: readonly CanvasPlace[]) => void) | undefined
  /** People can drag nodes, and move them with the arrow keys. */
  movable?: boolean | undefined
  /** Nodes are put down on multiples of this many pixels. */
  snap?: number | undefined
  /** The part that is shown, when the page keeps it. */
  view?: CanvasView | undefined
  /** Left out, it starts with everything in view, and stays so until someone moves it. */
  defaultView?: CanvasView | undefined
  /** Called when the view has come to rest. */
  onViewChange?: ((view: CanvasView) => void) | undefined
  /** How far out it goes. 1 is life size. */
  minZoom?: number | undefined
  /** How far in it goes. 1 is life size. */
  maxZoom?: number | undefined
  labels?: Partial<CanvasLabels> | undefined
  /** Gives `fit`, `zoomTo`, `reveal`, `arrange` and `nodes`. */
  ref?: Ref<CanvasHandle> | undefined
}

export const CanvasContext = createContext<{ stage: Stage; text: CanvasLabels } | null>(null)

const NONE: readonly never[] = []
const HINT_FOR = 2400

/** What the links of every node say, from its own side. */
function describe<Node extends CanvasNode>(nodes: readonly Node[], links: readonly CanvasLink[]) {
  const nameOf = new Map(nodes.map(({ id, label }) => [id, label]))
  const texts = new Map<string, CanvasLinkText[]>(nodes.map(({ id }) => [id, []]))
  for (const { from, to, fromPort, toPort, ends, signal = 'idle', label } of links) {
    const [a, b] = [nameOf.get(from), nameOf.get(to)]
    if (a === undefined || b === undefined) continue
    const about = { signal, label }
    texts.get(from)?.push({
      ...about,
      way: 'to',
      other: b,
      port: fromPort,
      otherPort: toPort,
      end: ends?.from,
      otherEnd: ends?.to,
    })
    if (from === to) continue
    texts.get(to)?.push({
      ...about,
      way: 'from',
      other: a,
      port: toPort,
      otherPort: fromPort,
      end: ends?.to,
      otherEnd: ends?.from,
    })
  }
  return texts
}

/** A surface with things on it and wires between them, to move around in, zoom and rearrange. */
export function Canvas<Node extends CanvasNode = CanvasNode>({
  label,
  nodes,
  links = NONE,
  groups: allGroups = NONE,
  renderNode,
  children,
  color,
  route = 'square',
  direction,
  selected: givenSelected,
  defaultSelected = NONE,
  onSelect,
  highlighted,
  folded: givenFolded,
  defaultFolded = NONE,
  onFoldedChange,
  onNodeMove,
  movable = true,
  snap = 0,
  view,
  defaultView,
  onViewChange,
  minZoom = 0.05,
  maxZoom = 2,
  labels,
  className,
  ref,
  ...rest
}: CanvasProps<Node>) {
  const id = useId()
  const text = { ...labelsIn(useLocale()), ...labels }
  const { motion, revision } = useDotwork()
  const filled = new Set(nodes.map(({ group }) => group))
  const groups = allGroups.filter((group) => filled.has(group.id))
  const [stage] = useState(() => new Stage(view ?? defaultView))
  const [ownSelected, setOwnSelected] = useState(defaultSelected)
  const [ownFolded, setOwnFolded] = useState(defaultFolded)
  const [tabStop, setTabStop] = useState<Stop | null>(null)
  const [said, setSaid] = useState('')
  const [hint, setHint] = useState<'wheel' | 'touch' | null>(null)
  const selected = givenSelected ?? ownSelected
  const folded = givenFolded ?? ownFolded

  const root = useRef<HTMLElement>(null)
  const ground = useRef<HTMLDivElement>(null)
  const resting = useRef<HTMLCanvasElement>(null)
  const live = useRef<HTMLCanvasElement>(null)
  const world = useRef<HTMLUListElement>(null)

  const fold = (next: readonly string[]) => {
    setOwnFolded(next)
    onFoldedChange?.(next)
  }
  const choose = (next: readonly string[]) => {
    setOwnSelected(next)
    onSelect?.(next)
  }
  const handlers = {
    selected: () => selected,
    press: (node: string, more: boolean) => {
      const others = selected.filter((other) => other !== node)
      const isChosen = others.length < selected.length
      if (more) choose(isChosen ? others : [...others, node])
      else choose(isChosen && others.length === 0 ? [] : [node])
    },
    toggle: (group: string) =>
      fold(folded.includes(group) ? folded.filter((one) => one !== group) : [...folded, group]),
    clear: () => {
      if (selected.length > 0) choose([])
    },
    current: setTabStop,
    moved: (stop: Stop, x: number, y: number) => {
      const name = [
        ...nodes.map((node) => [nodeStop(node.id), node.label] as const),
        ...groups.map((group) => [groupStop(group.id), group.label] as const),
      ].find(([one]) => one === stop)
      setSaid(text.moved(name?.[1] ?? '', x, y))
    },
    hint: setHint,
  }
  const latest = useRef({ handlers, motion })
  latest.current = { handlers, motion }

  useLayoutEffect(() => {
    if (!root.current || !ground.current || !resting.current || !live.current || !world.current)
      return
    const parts = {
      root: root.current,
      ground: ground.current,
      rest: resting.current,
      live: live.current,
      world: world.current,
    }
    const detach = stage.attach(parts, latest.current.motion)
    const now = () => latest.current.handlers
    const deafen = listen(root.current, stage, {
      selected: () => now().selected(),
      press: (node, more) => now().press(node, more),
      toggle: (group) => now().toggle(group),
      clear: () => now().clear(),
      current: (stop) => now().current(stop),
      moved: (stop, x, y) => now().moved(stop, x, y),
      hint: (kind) => now().hint(kind),
    })
    return () => {
      deafen()
      detach()
    }
  }, [stage])

  useLayoutEffect(() => stage.setMotion(motion), [stage, motion])

  // After every render, because the stage itself finds out what is different.
  useLayoutEffect(() => {
    stage.show({
      nodes,
      groups: groups.map((group) => group.id),
      links,
      folded: new Set(folded),
      selected,
      highlighted,
      color,
      route,
      direction,
      snap,
      movable,
      limits: { min: minZoom, max: maxZoom },
      view,
      onMove: onNodeMove,
      onView: onViewChange,
    })
  })

  useEffect(() => stage.refresh(revision), [stage, revision])

  useEffect(() => {
    if (!hint) return
    const timer = setTimeout(() => setHint(null), HINT_FOR)
    return () => clearTimeout(timer)
  }, [hint])

  // One string, so that a render without a new problem does not repeat the old ones.
  const problems = inDevelopment() ? problemsOf(nodes, links).join('. ') : ''
  useEffect(() => {
    if (problems) console.warn(`Canvas: ${problems}.`)
  }, [problems])

  useImperativeHandle(ref, () => ({
    fit: () => stage.fit(),
    zoomTo: (zoom) => stage.zoomTo(zoom),
    reveal: (node) => {
      const group = nodes.find((one) => one.id === node)?.group
      if (group !== undefined && folded.includes(group)) fold(folded.filter((one) => one !== group))
      stage.reveal(node)
    },
    arrange: () => stage.tidy(),
    nodes: () => stage.nodes(),
  }))

  const texts = describe(nodes, links)
  const keys = linkKeys(links)
  const groupIds = new Set(groups.map((group) => group.id))
  const isFolded = ({ group }: CanvasNode) =>
    group !== undefined && groupIds.has(group) && folded.includes(group)
  const stops = [
    ...nodes.filter((node) => !isFolded(node)).map((node) => nodeStop(node.id)),
    ...groups.map((group) => groupStop(group.id)),
  ]
  const tabbable = tabStop !== null && stops.includes(tabStop) ? tabStop : stops[0]

  return (
    <section
      {...rest}
      ref={root}
      aria-label={label}
      aria-describedby={`${id}-help`}
      tabIndex={-1}
      data-movable={movable || undefined}
      className={className ? `dw-canvas ${className}` : 'dw-canvas'}
    >
      <p id={`${id}-help`} className="dw-hidden">
        {text.help}
      </p>
      <div ref={ground} className="dw-canvas-layer" aria-hidden="true">
        {groups.map((group) => (
          <div
            key={group.id}
            className="dw-canvas-area"
            data-dw-area={group.id}
            data-folded={folded.includes(group.id) || undefined}
            style={group.color ? { color: cssColor(group.color) } : undefined}
          />
        ))}
      </div>
      <span className="dw-canvas-wires" aria-hidden="true">
        <canvas ref={resting} className="dw-canvas-rest" />
        <canvas ref={live} className="dw-canvas-live" />
      </span>
      <ul ref={world} className="dw-canvas-layer dw-canvas-world">
        {groups.map((group) => {
          const isShut = folded.includes(group.id)
          const inside = nodes.filter((node) => node.group === group.id).length
          return (
            <li key={`group ${group.id}`} className="dw-canvas-item">
              <button
                type="button"
                className="dw-canvas-head"
                data-dw-group={group.id}
                data-folded={isShut || undefined}
                aria-expanded={!isShut}
                tabIndex={tabbable === groupStop(group.id) ? 0 : -1}
                style={group.color ? { color: cssColor(group.color) } : undefined}
              >
                {group.label}
                {isShut ? <small> {text.count(inside)}</small> : null}
              </button>
            </li>
          )
        })}
        {nodes.map((node, i) => {
          const isChosen = selected.includes(node.id)
          const current = tabbable === nodeStop(node.id)
          const hidden = isFolded(node)
          return (
            <li
              key={`node ${node.id}`}
              className="dw-canvas-item dw-canvas-node"
              data-dw-node={node.id}
              data-selected={isChosen || undefined}
              data-folded={hidden || undefined}
              inert={hidden}
            >
              <button
                type="button"
                data-dw-grip=""
                className={renderNode ? 'dw-canvas-grip' : 'dw-canvas-name'}
                aria-label={renderNode ? node.label : undefined}
                aria-pressed={isChosen}
                aria-describedby={`${id}-${i}`}
                tabIndex={current ? 0 : -1}
              >
                {renderNode ? null : node.label}
              </button>
              {renderNode?.(node, { selected: isChosen, current })}
              <span id={`${id}-${i}`} className="dw-hidden">
                {text.links(texts.get(node.id) ?? NONE)}
              </span>
            </li>
          )
        })}
        {links.map(({ label: word }, i) =>
          word ? (
            <li
              key={`link ${keys[i]}`}
              className="dw-canvas-item dw-canvas-label"
              data-dw-link={keys[i]}
              aria-hidden="true"
            >
              {word}
            </li>
          ) : null,
        )}
      </ul>
      {nodes.length === 0 ? <p className="dw-canvas-empty">{text.empty}</p> : null}
      <p className="dw-canvas-hint" data-shown={hint !== null || undefined} aria-hidden="true">
        {hint === 'touch' ? text.touchHint : text.wheelHint}
      </p>
      <span role="status" className="dw-hidden">
        {said}
      </span>
      <CanvasContext value={{ stage, text }}>
        {children ? (
          <div className="dw-canvas-over" data-dw-over="">
            {children}
          </div>
        ) : null}
      </CanvasContext>
    </section>
  )
}

/** Tells a developer what is left out, because types cannot check that an id exists. */
function problemsOf(nodes: readonly CanvasNode[], links: readonly CanvasLink[]): string[] {
  const seen = new Set<string>()
  const twice = nodes.flatMap(({ id }) => {
    if (seen.has(id)) return [`there is more than one node "${id}"`]
    seen.add(id)
    return []
  })
  const missing = links.flatMap(({ from, to }) =>
    [from, to]
      .filter((id) => !seen.has(id))
      .map((id) => `the link from "${from}" to "${to}" is left out, there is no node "${id}"`),
  )
  return [...twice, ...missing]
}
