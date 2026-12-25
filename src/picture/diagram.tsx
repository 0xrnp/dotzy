import {
  type CSSProperties,
  Fragment,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react'
import { cssColor } from '../engine/palette'
import { useDotwork } from '../look/provider'
import { Scroller } from './picture'
import { type Place, Stage, type StageLink } from './stage'
import './diagram.css'

export interface DiagramNode {
  id: string
  content: ReactNode
}

export interface DiagramLink extends StageLink {
  arrow?: boolean | undefined
  label?: ReactNode
}

export interface DiagramProps {
  /** Names the box when it scrolls. */
  label: string
  nodes: readonly DiagramNode[]
  links: readonly DiagramLink[]
  place: Place
  focus?: readonly string[] | undefined
  /** Shown when there are no nodes. */
  empty?: string | undefined
  /** The nodes say everything themselves, such as a table. Wires are then drawn on top of them. */
  spoken?: boolean | undefined
}

/** Nodes and the wires between them, for the eye only. The picture around it must say the same in text. */
export function Diagram({
  label,
  nodes,
  links,
  place,
  focus = [],
  empty,
  spoken = false,
}: DiagramProps) {
  const view = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<Stage | null>(null)
  const { motion, revision } = useDotwork()
  const first = useRef(motion)

  useLayoutEffect(() => {
    if (!view.current || !sheet.current || !canvas.current) return
    const parts = { view: view.current, sheet: sheet.current, canvas: canvas.current }
    const made = new Stage(parts, first.current)
    stage.current = made
    return () => {
      made.destroy()
      stage.current = null
    }
  }, [])

  useLayoutEffect(() => {
    stage.current?.setMotion(motion)
  }, [motion])

  // After every render, because the stage itself finds out what is different.
  useLayoutEffect(() => {
    const find = (kind: 'node' | 'label' | 'head') => {
      // Only our own. What a page puts inside a node may have such names too.
      const all = [...(sheet.current?.children ?? [])] as HTMLElement[]
      return new Map(
        all.flatMap((element) => {
          const key = element.dataset[kind]
          return key === undefined ? [] : [[key, element]]
        }),
      )
    }
    stage.current?.show({
      place,
      nodes: find('node'),
      labels: find('label'),
      heads: find('head'),
      links,
      focus,
    })
  })

  useEffect(() => {
    stage.current?.refresh(revision)
  }, [revision])

  return (
    <Scroller label={label} box={view}>
      <div
        ref={sheet}
        className="dw-diagram"
        aria-hidden={spoken ? undefined : true}
        data-over={spoken || undefined}
      >
        <span className="dw-diagram-wires" aria-hidden="true">
          <canvas ref={canvas} />
        </span>
        {empty && nodes.length === 0 ? <span className="dw-diagram-empty">{empty}</span> : null}
        {links.map(({ key, look, arrow, label }) => (
          <Fragment key={key}>
            {arrow ? (
              <span
                aria-hidden="true"
                className="dw-diagram-head"
                data-head={key}
                data-signal={look.after ?? look.signal}
                data-past={look.past || undefined}
                style={
                  look.color ? ({ '--dw-head': cssColor(look.color) } as CSSProperties) : undefined
                }
              />
            ) : null}
            {label === undefined ? null : (
              <span className="dw-diagram-label" data-label={key}>
                {label}
              </span>
            )}
          </Fragment>
        ))}
        {nodes.map(({ id, content }) => (
          <div key={id} className="dw-diagram-node" data-node={id}>
            {content}
          </div>
        ))}
      </div>
    </Scroller>
  )
}
