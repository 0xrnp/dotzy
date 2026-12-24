import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'
import { useLook } from '../look/provider'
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
  const { look, motion, revision } = useLook()
  const first = useRef({ look, motion })

  useLayoutEffect(() => {
    if (!view.current || !sheet.current || !canvas.current) return
    const parts = { view: view.current, sheet: sheet.current, canvas: canvas.current }
    const made = new Stage(parts, first.current.look.painter, first.current.motion)
    stage.current = made
    return () => {
      made.destroy()
      stage.current = null
    }
  }, [])

  useLayoutEffect(() => {
    stage.current?.look(look.painter, motion)
  }, [look, motion])

  // After every render, because the stage itself finds out what is different.
  useLayoutEffect(() => {
    const find = (kind: 'node' | 'label' | 'head') => {
      const all = sheet.current?.querySelectorAll<HTMLElement>(`[data-${kind}]`) ?? []
      return new Map([...all].map((element) => [element.dataset[kind] ?? '', element]))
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
        className="ww-diagram"
        aria-hidden={spoken ? undefined : true}
        data-over={spoken || undefined}
      >
        <span className="ww-diagram-wires" aria-hidden="true">
          <canvas ref={canvas} />
        </span>
        {empty && nodes.length === 0 ? <span className="ww-diagram-empty">{empty}</span> : null}
        {links.map(({ key, look, arrow, label }) => (
          <Fragment key={key}>
            {arrow ? (
              <span
                aria-hidden="true"
                className="ww-diagram-head"
                data-head={key}
                data-signal={look.after ?? look.signal}
                data-past={look.past || undefined}
              />
            ) : null}
            {label === undefined ? null : (
              <span className="ww-diagram-label" data-label={key}>
                {label}
              </span>
            )}
          </Fragment>
        ))}
        {nodes.map(({ id, content }) => (
          <div key={id} className="ww-diagram-node" data-node={id}>
            {content}
          </div>
        ))}
      </div>
    </Scroller>
  )
}
