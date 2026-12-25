import { type ComponentPropsWithoutRef, useEffect, useId, useState } from 'react'
import { Icon } from '../look/icon'
import { useLive } from '../look/use-live'
import './contents.css'

export interface ContentsHeading {
  id: string
  text: string
  level: number
}

export interface ContentsProps
  extends Omit<ComponentPropsWithoutRef<'nav'>, 'children' | 'className'> {
  className?: string | undefined
  /** The id of the element whose headings are listed. The first `article` or `main` if left out. */
  contentId?: string | undefined
  /**
   * The headings, when the app knows them, as most Markdown tools do. Then the list is also there
   * without scripts. Otherwise they are read from the page.
   */
  headings?: readonly ContentsHeading[] | undefined
  /** Heading levels to list. */
  levels?: readonly number[] | undefined
  label?: string | undefined
}

const LEVELS = [2, 3]

const slug = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '') || 'section'

function collect(root: Element, levels: readonly number[]): ContentsHeading[] {
  const found = root.querySelectorAll<HTMLElement>(levels.map((level) => `h${level}`).join())
  return [...found].map((heading) => {
    const text = heading.textContent ?? ''
    // Markdown often gives no ids, and a link needs one.
    if (!heading.id) {
      const base = slug(text)
      let id = base
      for (let n = 2; document.getElementById(id); n++) id = `${base}-${n}`
      heading.id = id
    }
    return { id: heading.id, text, level: Number(heading.tagName.slice(1)) }
  })
}

const same = (a: readonly ContentsHeading[], b: readonly ContentsHeading[]) =>
  a.length === b.length &&
  a.every((one, i) => one.id === b[i]?.id && one.text === b[i]?.text && one.level === b[i]?.level)

function useHeadings(
  given: readonly ContentsHeading[] | undefined,
  contentId: string | undefined,
  levels: readonly number[],
) {
  const [found, setFound] = useState<ContentsHeading[]>([])
  const wanted = levels.join()
  useEffect(() => {
    if (given) return
    const root = contentId
      ? document.getElementById(contentId)
      : document.querySelector('article, main')
    if (!root) return
    const read = () => {
      const next = collect(root, wanted.split(',').map(Number))
      setFound((old) => (same(old, next) ? old : next))
    }
    read()
    const observer = new MutationObserver(read)
    observer.observe(root, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [given, contentId, wanted])
  return given ?? found
}

/** The last heading that has passed the upper part of the screen. */
function useReading(headings: readonly ContentsHeading[]) {
  const [reading, setReading] = useState<string>()
  useEffect(() => {
    let frame = 0
    const measure = () => {
      frame = 0
      const line = Math.min(innerHeight * 0.3, 200)
      const page = document.documentElement
      const ended = scrollY > 0 && scrollY + innerHeight >= page.scrollHeight - 2
      let current = headings[0]?.id
      for (const { id } of headings) {
        const top = document.getElementById(id)?.getBoundingClientRect().top
        // At the end of the page the last headings can never reach the line.
        if (top !== undefined && top <= (ended ? innerHeight : line)) current = id
      }
      setReading(current)
    }
    const soon = () => {
      frame ||= requestAnimationFrame(measure)
    }
    measure()
    // Captured, so that an article inside its own scrolling box is followed too.
    addEventListener('scroll', soon, { capture: true, passive: true })
    addEventListener('resize', soon)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('scroll', soon, { capture: true })
      removeEventListener('resize', soon)
    }
  }, [headings])
  return reading
}

export function Contents({
  className,
  contentId,
  headings: given,
  levels = LEVELS,
  label = 'On this page',
  ...rest
}: ContentsProps) {
  const live = useLive()
  const headings = useHeadings(given, contentId, levels)
  const reading = useReading(headings)
  const [open, setOpen] = useState(false)
  const listId = useId()
  const top = Math.min(...headings.map((heading) => heading.level))

  if (headings.length === 0) return null
  return (
    <nav
      {...rest}
      aria-label={label}
      className={className ? `dz-toc ${className}` : 'dz-toc'}
      data-live={live || undefined}
      data-open={open || undefined}
    >
      <p className="dz-toc-label">{label}</p>
      {live ? (
        <button
          type="button"
          className="dz-toc-toggle"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen(!open)}
        >
          {label}
          <Icon name={open ? 'minus' : 'plus'} />
        </button>
      ) : null}
      <div id={listId} className="dz-toc-body">
        <ol>
          {headings.map((heading) => (
            <li key={heading.id} data-depth={heading.level - top}>
              <a
                href={`#${heading.id}`}
                aria-current={heading.id === reading ? 'location' : undefined}
                onClick={() => setOpen(false)}
              >
                {heading.text}
              </a>
            </li>
          ))}
        </ol>
      </div>
    </nav>
  )
}
