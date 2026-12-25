import { Button as BaseButton } from '@base-ui/react/button'
import {
  type ComponentPropsWithoutRef,
  type Ref,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { useDotwork } from '../look/provider'
import { arrange, linkKey } from './layout'
import { type LinkState, Stage } from './stage'
import './wire-graph.css'

export type WireGraphNeed = 'all' | 'any' | 'optional'

export interface WireGraphNode {
  id: string
  /** Cut off after 28 letters in the drawing, never for assistive technology. */
  label: string
  signal?: Signal | undefined
  /** One or two words under the name that say what the signal means here, for example "stops". */
  note?: string | undefined
  disabled?: boolean | undefined
}

/** `to` depends on `from`, so a failure travels from `from` to `to`. */
export interface WireGraphLink {
  from: string
  to: string
  /** `all`: it must work. `any`: one of the `any` links must work. `optional`: `to` can live without it. */
  needs?: WireGraphNeed | undefined
  signal?: Signal | undefined
  /** Lit share from 0 to 1, when it is not the signal's own. */
  value?: number | undefined
  /** Lit share per second. Eases when left out. */
  rate?: number | undefined
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

export interface WireGraphDependency {
  label: string
  needs: WireGraphNeed
  signal: Signal
}

export interface WireGraphHandle {
  /** Scrolls the graph sideways until this node is in the middle. */
  scrollToNode: (id: string) => void
}

export interface WireGraphProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the graph for assistive technology. */
  label: string
  /** What is connected. */
  nodes: readonly WireGraphNode[]
  /** What depends on what, by the ids of the nodes. */
  links: readonly WireGraphLink[]
  /** The colour of every wire that works, runs or is finished, unless the link has its own. */
  color?: Tone | undefined
  /** Makes every node a button. */
  onNodePress?: ((id: string) => void) | undefined
  /** Id of the node that the rest of the page is about. */
  selected?: string | undefined
  /** The text that assistive technology gets instead of the wires. */
  describe?:
    | ((node: WireGraphNode, dependencies: readonly WireGraphDependency[]) => string)
    | undefined
  /** Gives `scrollToNode(id)`. */
  ref?: Ref<WireGraphHandle> | undefined
}

const STRANDS: Record<WireGraphNeed, LinkState['strands']> = { all: 3, any: 2, optional: 1 }

const WORDS: Record<Signal, string> = {
  idle: '',
  lit: '',
  live: 'working',
  busy: 'busy',
  done: 'done',
  strained: 'strained',
  failed: 'failed',
  down: 'down',
  open: 'not connected',
}
const DAMAGE: readonly Signal[] = ['failed', 'down', 'strained']
const WORK: readonly Signal[] = ['live', 'busy', 'done']
const HEALTHY: readonly Signal[] = ['idle', 'lit', 'live', 'done']

function describeInEnglish(
  { signal = 'idle' }: WireGraphNode,
  all: readonly WireGraphDependency[],
) {
  const list = (needs: WireGraphNeed, word: string) =>
    all
      .filter((one) => one.needs === needs)
      .map(({ label, signal }) =>
        HEALTHY.includes(signal) ? label : `${label} (${WORDS[signal]})`,
      )
      .join(word)
  const parts = [
    WORDS[signal] && `Is ${WORDS[signal]}`,
    list('all', ' and ') && `Needs ${list('all', ' and ')}`,
    list('any', ' or ') && `Needs ${list('any', ' or ')}`,
    list('optional', ' and ') && `Can work without ${list('optional', ' and ')}`,
    all.length === 0 && 'Needs nothing',
  ]
  return parts
    .filter(Boolean)
    .map((part) => `${part}.`)
    .join(' ')
}

/** Draws what depends on what. Places names and wires by itself, from left to right. */
export function WireGraph({
  label,
  nodes,
  links,
  color,
  onNodePress,
  selected,
  describe = describeInEnglish,
  className,
  ref,
  ...rest
}: WireGraphProps) {
  const id = useId()
  const view = useRef<HTMLElement>(null)
  const sheet = useRef<HTMLUListElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const elements = useRef(new Map<string, HTMLElement>())
  const stage = useRef<Stage | null>(null)
  const { motion, revision } = useDotwork()
  const latest = useRef(motion)
  latest.current = motion

  // Apps pass new arrays on every render. Only new names or links may move anything.
  const shape = JSON.stringify([
    nodes.map((node) => node.id),
    links.map(({ from, to }) => ({ from, to })),
  ])
  const arrangement = useMemo(
    () => arrange(...(JSON.parse(shape) as Parameters<typeof arrange>)),
    [shape],
  )
  const nodeOf = new Map(nodes.toReversed().map((node) => [node.id, node]))
  const linkOf = new Map(links.toReversed().map((link) => [linkKey(link), link]))

  const dependencies = new Map<string, WireGraphDependency[]>()
  const states = new Map<string, LinkState>()
  for (const { key, from, to } of arrangement.routes) {
    const link = linkOf.get(key)
    const { needs = 'all', signal = 'idle', value, rate = 0 } = link ?? {}
    states.set(key, {
      strands: STRANDS[needs],
      signal,
      value,
      rate,
      color: link?.color ?? (WORK.includes(signal) ? color : undefined),
    })
    const known = dependencies.get(to) ?? []
    dependencies.set(to, [...known, { label: nodeOf.get(from)?.label ?? from, needs, signal }])
  }

  useLayoutEffect(() => {
    if (!view.current || !sheet.current || !canvas.current) return
    const parts = { view: view.current, sheet: sheet.current, canvas: canvas.current }
    const made = new Stage(parts, latest.current)
    stage.current = made
    return () => {
      made.destroy()
      stage.current = null
    }
  }, [])

  useLayoutEffect(() => {
    stage.current?.setMotion(motion)
  }, [motion])

  useLayoutEffect(() => {
    stage.current?.arrange(arrangement, elements.current)
  }, [arrangement])

  // After every render, because the stage itself finds out which links are different.
  useLayoutEffect(() => {
    stage.current?.signal(states)
  })

  useEffect(() => {
    stage.current?.refresh(revision)
  }, [revision])

  useEffect(() => {
    if (!inDevelopment()) return
    for (const problem of arrangement.skipped) console.warn(`WireGraph: ${problem}.`)
  }, [arrangement])

  useImperativeHandle(ref, () => ({ scrollToNode: (id) => stage.current?.reveal(id) }), [])

  // Read from left to right, whatever the order of the props.
  const names = arrangement.columns
    .flat()
    .flatMap(({ node }) => (node === null ? [] : (nodeOf.get(node) ?? [])))
  return (
    <figure
      {...rest}
      ref={view}
      aria-label={label}
      className={className ? `dw-graph ${className}` : 'dw-graph'}
    >
      <span aria-hidden="true">
        <canvas ref={canvas} />
      </span>
      <ul ref={sheet}>
        {names.map((node, i) => {
          const { signal = 'idle' } = node
          const note = node.note ?? (DAMAGE.includes(signal) ? WORDS[signal] : '')
          const text = describe(node, dependencies.get(node.id) ?? [])
          const current = node.id === selected || undefined
          const inside = (
            <>
              <span className="dw-graph-label" data-label={node.label}>
                {node.label}
              </span>
              {note ? <span className="dw-graph-note"> {note}</span> : null}
            </>
          )
          return (
            <li
              key={node.id}
              data-signal={signal}
              ref={(element) => {
                if (element) elements.current.set(node.id, element)
                return () => {
                  elements.current.delete(node.id)
                }
              }}
            >
              {onNodePress ? (
                <BaseButton
                  className="dw-graph-name"
                  disabled={node.disabled ?? false}
                  aria-current={current}
                  aria-describedby={`${id}-${i}`}
                  onClick={() => onNodePress(node.id)}
                  onFocus={({ currentTarget }) => {
                    // Browsers leave a half hidden name where it is. Not for a mouse, or the
                    // name would slide away before the press ends.
                    if (currentTarget.matches(':focus-visible'))
                      currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                  }}
                >
                  {inside}
                </BaseButton>
              ) : (
                <span className="dw-graph-name" aria-current={current}>
                  {inside}
                </span>
              )}
              <span id={`${id}-${i}`} className="dw-hidden" hidden={Boolean(onNodePress)}>
                {text}
              </span>
            </li>
          )
        })}
      </ul>
    </figure>
  )
}
