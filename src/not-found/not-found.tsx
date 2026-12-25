import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import { DotDisplay } from '../dot-display'
import { plainLink, type RenderLink } from '../link'
import { useLive } from '../look/use-live'
import { SnakeGame } from '../snake-game'
import { Wire } from '../wire'
import '../button/button.css'
import './not-found.css'

export interface NotFoundProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title' | 'children'> {
  /** The number on the display. */
  code?: string | number | undefined
  title?: ReactNode
  /** What happened, under the title. `null` leaves it out. */
  children?: ReactNode
  /** Where the way home leads. */
  homeHref?: string | undefined
  homeLabel?: string | undefined
  /** Draws the way home with your router's own link. */
  renderLink?: RenderLink | undefined
  /** A way to look for the page, such as a `SiteSearch`. */
  search?: ReactNode
  /** What the play button brings out. `null` offers no game. */
  game?: ReactNode
  /** The button that brings the game out. */
  playLabel?: string | undefined
  /** The same button while the game is out. */
  closeLabel?: string | undefined
  /** Level of the title's heading. */
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6 | undefined
}

const CUT = { taper: false, swell: 0.6, sag: 14, gap: 12, every: 70 } as const
const UNDER = { taper: false, swell: 0.6, sag: 5, gap: 6, every: 70 } as const

/** A page for an address that leads nowhere: the number, a cut wire, a way home and a game. */
export function NotFound({
  code = 404,
  title = 'This page is not here',
  children = 'The link to it is broken, or the page has moved.',
  homeHref = '/',
  homeLabel = 'Go home',
  renderLink = plainLink,
  search,
  game = <SnakeGame />,
  playLabel = 'Play a game while you are here',
  closeLabel = 'Put the game away',
  headingLevel = 1,
  className,
  ...rest
}: NotFoundProps) {
  const live = useLive()
  const id = useId()
  const [near, setNear] = useState(false)
  const [open, setOpen] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const Heading = `h${headingLevel}` as const
  const number = typeof code === 'number' && !Number.isFinite(code) ? '404' : String(code)
  const playable = game !== null && game !== false

  // Keys go to the game at once: to its board, or else to the first thing in it.
  useEffect(() => {
    if (!open) return
    const inside = stage.current
    const first =
      inside?.querySelector('[role="application"]') ?? inside?.querySelector('button, [tabindex]')
    if (first instanceof HTMLElement) first.focus()
  }, [open])

  return (
    <div {...rest} className={className ? `dw-not-found ${className}` : 'dw-not-found'}>
      <DotDisplay className="dw-not-found-code" size={16}>
        {number}
      </DotDisplay>
      {/* Pointing at the way home joins it. */}
      <Wire className="dw-not-found-cut" signal={near ? 'lit' : 'open'} options={CUT} />
      <Heading className="dw-not-found-title">{title}</Heading>
      {children ? <div className="dw-not-found-body">{children}</div> : null}
      <div className="dw-not-found-ways">
        {renderLink({
          href: homeHref,
          className: 'dw-button dw-not-found-home',
          onPointerEnter: () => setNear(true),
          onPointerLeave: () => setNear(false),
          onFocus: () => setNear(true),
          onBlur: () => setNear(false),
          children: (
            <>
              <span className="dw-button-label">{homeLabel}</span>
              <Wire className="dw-button-wire" signal={near ? 'lit' : 'idle'} options={UNDER} />
            </>
          ),
        })}
        {search}
      </div>
      {playable ? (
        <>
          {live ? (
            <Button
              className="dw-not-found-play"
              variant="quiet"
              aria-expanded={open}
              aria-controls={id}
              onClick={() => setOpen(!open)}
            >
              {open ? closeLabel : playLabel}
            </Button>
          ) : null}
          <div ref={stage} id={id} className="dw-not-found-game">
            {open ? game : null}
          </div>
        </>
      ) : null}
    </div>
  )
}
