import { Button } from '@base-ui/react/button'
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Dialog } from '../dialog'
import { Icon } from '../look/icon'
import { useDotwork } from '../look/provider'
import { Wire } from '../wire'
import { Picture } from './picture'
import './gallery.css'

export interface GalleryPicture {
  src: string
  /** What is in the picture, for people who do not see it. */
  alt: string
  /** The size of the file, or any two numbers with the same shape. They keep its place. */
  width: number
  height: number
  caption?: ReactNode
  /** A larger file, for when it is opened. */
  large?: string | undefined
}

export interface GalleryProps
  extends Omit<ComponentPropsWithoutRef<'ul'>, 'children' | 'className'> {
  className?: string | undefined
  /** What is shown, in order. */
  pictures: readonly GalleryPicture[]
  /** About how high a row is, in pixels. A row is made to fit, and is lower on a phone. */
  rowHeight?: number | undefined
  /** Names the gallery, and is the title over an opened picture. */
  label?: string | undefined
  /** Puts the place in words. It counts from 1. */
  position?: ((place: number, total: number) => string) | undefined
  previousLabel?: string | undefined
  nextLabel?: string | undefined
  closeLabel?: string | undefined
  emptyText?: ReactNode
}

const WIRE = { taper: false, swell: 0.4, glow: 0 } as const
/** Scrolling has come to rest after this long without an event. */
const REST = 150

const shape = ({ width, height }: GalleryPicture) =>
  ({ '--dw-gallery-shape': width / height }) as CSSProperties

export function Gallery({
  className,
  pictures,
  rowHeight = 220,
  label = 'Pictures',
  position = (place, total) => `${place} of ${total}`,
  previousLabel = 'Previous picture',
  nextLabel = 'Next picture',
  closeLabel,
  emptyText = 'No pictures yet',
  style,
  ...rest
}: GalleryProps) {
  const { motion } = useDotwork()
  const list = useRef<HTMLUListElement>(null)
  const view = useRef<HTMLUListElement>(null)
  const onward = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  /** Where a scroll that is still going will end, so that quick presses add up. */
  const heading = useRef<number | null>(null)
  const total = pictures.length
  const shown = Math.min(at, total - 1)

  const goTo = (index: number) => {
    const target = Math.min(total - 1, Math.max(0, index))
    heading.current = target
    view.current?.scrollTo({
      left: target * view.current.clientWidth,
      behavior: motion === 'off' ? 'instant' : 'smooth',
    })
  }
  const move = (by: number) => goTo((heading.current ?? shown) + by)
  const show = (index: number) => {
    // What leaves cannot keep the focus, such as a link in its caption.
    if (view.current?.contains(document.activeElement))
      onward.current?.focus({ preventScroll: true })
    setAt(index)
  }

  const onPress = (event: MouseEvent, index: number) => {
    // With one of these it is a link to the file, like any other.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    heading.current = null
    setAt(index)
    setOpen(true)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    // With one of these it is for the browser, such as going back.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (event.key === 'ArrowRight') move(1)
    else if (event.key === 'ArrowLeft') move(-1)
    else if (event.key === 'Home') goTo(0)
    else if (event.key === 'End') goTo(total - 1)
    else return
    event.preventDefault()
  }

  if (total === 0) return <p className="dw-gallery-empty">{emptyText}</p>
  return (
    <>
      <ul
        aria-label={label}
        {...rest}
        ref={list}
        className={className ? `dw-gallery ${className}` : 'dw-gallery'}
        style={{ '--dw-gallery-row': `${rowHeight}px`, ...style } as CSSProperties}
      >
        {pictures.map((picture, i) => (
          <li key={picture.src} style={shape(picture)}>
            {/* Without scripts it opens the file. */}
            <a
              className="dw-gallery-open"
              href={picture.large ?? picture.src}
              aria-haspopup="dialog"
              onClick={(event) => onPress(event, i)}
            >
              <Picture
                src={picture.src}
                alt={picture.alt}
                width={picture.width}
                height={picture.height}
                loading="lazy"
              />
            </a>
          </li>
        ))}
      </ul>
      <Dialog
        className="dw-gallery-dialog"
        title={label}
        open={open}
        onOpenChange={setOpen}
        closeLabel={closeLabel}
        initialFocus={onward}
        // Back to the picture that was seen last, which may not be the one that was pressed.
        finalFocus={() => {
          const link = list.current?.children[shown]?.querySelector('a')
          link?.scrollIntoView({ block: 'nearest' })
          return link ?? true
        }}
        onKeyDown={onKeyDown}
      >
        <Slides view={view} pictures={pictures} shown={shown} onShow={show} heading={heading} />
        {total > 1 ? (
          <div className="dw-gallery-bar">
            <Button
              className="dw-gallery-button"
              aria-label={previousLabel}
              disabled={shown === 0}
              focusableWhenDisabled
              onClick={() => move(-1)}
            >
              <Icon name="arrow-left" />
            </Button>
            <Button
              ref={onward}
              className="dw-gallery-button"
              aria-label={nextLabel}
              disabled={shown === total - 1}
              focusableWhenDisabled
              onClick={() => move(1)}
            >
              <Icon name="arrow-right" />
            </Button>
            <Wire className="dw-gallery-wire" value={(shown + 1) / total} options={WIRE} />
            <span className="dw-gallery-position" aria-live="polite">
              {position(shown + 1, total)}
            </span>
          </div>
        ) : null}
      </Dialog>
    </>
  )
}

interface SlidesProps {
  view: RefObject<HTMLUListElement | null>
  pictures: readonly GalleryPicture[]
  shown: number
  onShow: (index: number) => void
  heading: RefObject<number | null>
}

/** Swiping is scrolling, so the browser does it. Mounted for as long as the dialog is open. */
function Slides({ view, pictures, shown, onShow, heading }: SlidesProps) {
  const first = useRef(shown)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useLayoutEffect(() => {
    if (view.current) view.current.scrollLeft = first.current * view.current.clientWidth
  }, [view])
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <ul
      ref={view}
      className="dw-gallery-view"
      onScroll={({ currentTarget: box }) => {
        const next = Math.round(box.scrollLeft / (box.clientWidth || 1))
        if (next !== shown) onShow(next)
        clearTimeout(timer.current)
        timer.current = setTimeout(() => {
          heading.current = null
        }, REST)
      }}
    >
      {pictures.map((picture, i) => (
        <li key={picture.src} inert={i !== shown}>
          <figure className="dw-gallery-slide">
            <div className="dw-gallery-room">
              <div className="dw-gallery-large" style={shape(picture)}>
                {/* The one on each side is here before it is asked for. */}
                {Math.abs(i - shown) <= 1 ? (
                  <Picture
                    src={picture.large ?? picture.src}
                    alt={picture.alt}
                    width={picture.width}
                    height={picture.height}
                  />
                ) : null}
              </div>
            </div>
            {picture.caption ? <figcaption>{picture.caption}</figcaption> : null}
          </figure>
        </li>
      ))}
    </ul>
  )
}
