import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react'
import type { Frame } from '../player/frame'
import { Caption } from './caption'
import { type GraphMark, MARK_WORDS, type Marks } from './marks'
import './picture.css'

/** What every picture takes, beside its own data. */
export interface PictureProps<F extends Frame, M extends string>
  extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the picture for assistive technology. */
  label: string
  /** The frame to show, from 0. Leave it out inside a `<Player>`, which then decides. */
  step?: number | undefined
  /**
   * What the marks mean in this picture, for example `{ done: 'visited' }`. The ones you name are
   * explained under the picture, and assistive technology gets these words.
   */
  markLabels?: Partial<Record<M, string>> | undefined
  /** Replaces the text that assistive technology gets for a frame. */
  describe?: ((frame: F) => string) | undefined
}

interface ShellProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  label: string
  /** Shown under the picture when no player shows it. */
  caption: string | undefined
  /** Marks that are used, and have a name of their own. */
  legend: readonly (readonly [GraphMark, string])[]
  children: ReactNode
}

/** The figure around a picture. */
export function Shell({ label, caption, legend, children, className, ...rest }: ShellProps) {
  return (
    <figure
      {...rest}
      aria-label={label}
      className={className ? `dz-picture ${className}` : 'dz-picture'}
    >
      {children}
      {legend.length > 0 ? (
        <ul className="dz-picture-legend" aria-hidden="true">
          {legend.map(([mark, text]) => (
            <li key={mark}>
              <span className="dz-picture-box" data-mark={mark} />
              {text}
            </li>
          ))}
        </ul>
      ) : null}
      {caption ? (
        <figcaption>
          <Caption>{caption}</Caption>
        </figcaption>
      ) : null}
    </figure>
  )
}

/** Marks that some frame uses and that the author gave a name, in the order of the names. */
export function legendOf<M extends GraphMark>(
  frames: readonly { marks?: Marks<unknown, M> | undefined }[],
  labels: Partial<Record<M, string>> | undefined,
): (readonly [GraphMark, string])[] {
  const names: Partial<Record<GraphMark, string>> = labels ?? {}
  const used = (mark: GraphMark) =>
    frames.some(({ marks }) => {
      const all: Marks<unknown, GraphMark> = marks ?? {}
      return (all[mark]?.length ?? 0) > 0
    })
  return (Object.keys(MARK_WORDS) as GraphMark[]).flatMap((mark) => {
    const text = names[mark]
    return text && used(mark) ? [[mark, text] as const] : []
  })
}

/** Words for a mark, starting with a comma, or nothing. */
export function markText(
  mark: GraphMark | undefined,
  labels: Partial<Record<GraphMark, string>> | undefined,
): string {
  return mark ? `, ${labels?.[mark] ?? MARK_WORDS[mark]}` : ''
}

/** What the picture says, as a list for assistive technology. */
export function TextList({ lines }: { lines: readonly string[] }) {
  let at = 0
  return (
    <ul className="dz-hidden">
      {lines.map((line) => {
        const key = at
        at += line.length + 1
        return <li key={key}>{line}</li>
      })}
    </ul>
  )
}

interface ScrollerProps extends ComponentPropsWithoutRef<'div'> {
  label: string
  box?: RefObject<HTMLDivElement | null> | undefined
}

/** A box that scrolls sideways when its content is too wide, and then takes the focus and its keys. */
export function Scroller({ label, box, className, children, ...rest }: ScrollerProps) {
  const own = useRef<HTMLDivElement>(null)
  const view = box ?? own
  const [scrolls, setScrolls] = useState(false)
  useEffect(() => {
    const element = view.current
    if (!element) return
    const content = element.firstElementChild
    // Not `scrollWidth`, because for a moment a drawing that moves is larger than its content.
    const measure = () => {
      const { paddingLeft, paddingRight } = getComputedStyle(element)
      const room =
        element.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight)
      setScrolls(content instanceof HTMLElement && content.offsetWidth > room + 1)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    if (content) observer.observe(content)
    measure()
    return () => observer.disconnect()
  }, [view])
  return (
    <div
      {...rest}
      ref={view}
      {...(scrolls ? { role: 'group', 'aria-label': label, tabIndex: 0 } : {})}
      className={className ? `dz-picture-scroll ${className}` : 'dz-picture-scroll'}
    >
      {children}
    </div>
  )
}
