import {
  type ComponentPropsWithoutRef,
  type MouseEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Icon } from '../look/icon'
import { slugOf, textOf } from './text'
import './heading.css'

export interface HeadingProps extends Omit<ComponentPropsWithoutRef<'h2'>, 'className'> {
  className?: string | undefined
  /** From 1 to 6. */
  level?: 1 | 2 | 3 | 4 | 5 | 6 | undefined
  /**
   * Made from the words when left out. Give one to keep links working when the words change, and when
   * the same words come twice: without scripts both would have one id.
   */
  id?: string | undefined
  /** Read for the sign. It gets the words of the heading. */
  linkLabel?: ((title: string) => string) | undefined
  copiedLabel?: string | undefined
  copyFailedLabel?: string | undefined
}

const SHOWN_FOR = 1600

/** A link sign on the same grid as `Icon`. */
const LinkSign = () => (
  <svg className="dz-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d="m9 8.5 3-3a4.6 4.6 0 0 1 6.5 6.5l-3 3M15 15.5l-3 3A4.6 4.6 0 0 1 5.5 12l3-3m1 5.5 5-5" />
  </svg>
)

/** The first of `rule`, `rule-2`, `rule-3` that is free. An id that was given is never taken. */
function freeId(wanted: string, own: Element) {
  const taken = (id: string) =>
    [...document.querySelectorAll(`[id="${id}"]`)].some(
      (other) =>
        other !== own &&
        (!other.hasAttribute('data-dz-made-id') ||
          other.compareDocumentPosition(own) & Node.DOCUMENT_POSITION_FOLLOWING),
    )
  let id = wanted
  for (let n = 2; taken(id); n++) id = `${wanted}-${n}`
  return id
}

/** A heading that can be linked to. Pressing its sign copies the address. */
export function Heading({
  className,
  level = 2,
  id: given,
  children,
  linkLabel = (title) => (title ? `Copy the link to ${title}` : 'Copy the link to this part'),
  copiedLabel = 'Link copied',
  copyFailedLabel = 'Not copied. The link is in the address bar.',
  ...rest
}: HeadingProps) {
  const Tag = `h${level}` as const
  const title = textOf(children).trim()
  const wanted = given ?? slugOf(title)
  const [own, setOwn] = useState(wanted)
  const id = given ?? own
  const nameId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  const [copied, setCopied] = useState<boolean>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  // Two parts may have the same words. Written at once, before `Contents` reads it.
  useLayoutEffect(() => {
    if (given !== undefined || !heading.current) return
    const free = freeId(wanted, heading.current)
    setOwn(free)
    if (heading.current.id === free) return
    heading.current.id = free
    // The browser looked for it before it had this id.
    if (decodeURIComponent(location.hash.slice(1)) === free) heading.current.scrollIntoView()
  }, [given, wanted])

  const copy = async (event: MouseEvent<HTMLAnchorElement>) => {
    // With one of these it is a link like any other.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    clearTimeout(timer.current)
    const link = event.currentTarget
    try {
      await navigator.clipboard.writeText(link.href)
      setCopied(true)
    } catch {
      location.hash = id
      // Going to a place on the page takes the focus away.
      link.focus({ preventScroll: true })
      setCopied(false)
    }
    timer.current = setTimeout(() => setCopied(undefined), SHOWN_FOR)
  }

  return (
    <>
      <Tag
        {...rest}
        ref={heading}
        id={id}
        data-dz-made-id={given === undefined || undefined}
        // Without this the name of the sign would be a part of the heading's own.
        aria-labelledby={nameId}
        className={className ? `dz-heading ${className}` : 'dz-heading'}
      >
        <span id={nameId}>{children}</span>
        <a
          className="dz-heading-link"
          href={`#${id}`}
          aria-label={linkLabel(title)}
          data-copied={copied || undefined}
          onClick={copy}
        >
          {copied ? <Icon name="check" /> : <LinkSign />}
        </a>
      </Tag>
      {/* Outside, because `Contents` lists all the text in a heading. */}
      <span role="status" className="dz-hidden">
        {copied === undefined ? null : copied ? copiedLabel : copyFailedLabel}
      </span>
    </>
  )
}
