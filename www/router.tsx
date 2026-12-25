import { loads, pages } from 'virtual:dotwork/pages'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { type LinkProps, type RenderLink, Wire } from '../src'

/** The pages of each group, in the order of the site. */
export const byGroup = [...new Set(pages.map(({ group }) => group))].map((group) => ({
  group,
  found: pages.filter((page) => page.group === group),
}))

/** An address with everything that is needed to draw it. */
export interface View {
  kind: 'home' | 'overview' | 'component' | 'guide' | 'missing'
  path: string
  title: string
  note: string
  page: ReactNode
  /** An example on the page listens for Cmd K itself. */
  takesKey?: boolean
}

/** `/components/button/` and `/components/button.html` are the same page. */
const clean = (path: string) => path.replace(/(\/index)?\.html$/, '').replace(/\/+$/, '') || '/'

/** Loads what the address needs and nothing else. */
export async function open(address: string): Promise<View> {
  const path = clean(address)
  if (path === '/') {
    const { Home } = await import('./home')
    return {
      kind: 'home',
      path,
      title: 'React components drawn with dots',
      note: 'React components drawn with dots. A wire shows every state: it flows, runs, frays or breaks.',
      page: <Home />,
    }
  }
  if (path === '/components' || path === '/guides') {
    const { ComponentsPage, GuidesPage } = await import('./overview')
    const guides = path === '/guides'
    return {
      kind: 'overview',
      path,
      title: guides ? 'Guides' : 'Components',
      note: guides
        ? 'How to install Dotwork, give it your colours and build with it.'
        : 'Every component of Dotwork, by what it is for.',
      page: guides ? <GuidesPage /> : <ComponentsPage />,
    }
  }
  const info = pages.find(({ href }) => href === path)
  const loaded = await loads[path]?.()
  if (!info || !loaded) {
    const { NotFound } = await import('../src/not-found')
    return {
      kind: 'missing',
      path,
      title: 'Not found',
      note: 'There is no page here.',
      page: <NotFound renderLink={renderLink} />,
    }
  }
  const { title, note } = info
  if ('guide' in loaded) {
    const { GuidePage } = await import('./guide-page')
    const page = <GuidePage path={path} guide={loaded.guide} Body={loaded.default} />
    return { kind: 'guide', path, title, note, page }
  }
  const [{ default: demo }, { default: data }] = loaded
  const { ComponentPage } = await import('./component-page')
  return {
    kind: 'component',
    path,
    title,
    note,
    page: <ComponentPage path={path} info={data} Demo={demo.Demo} />,
    takesKey: data.example.includes('hotkey="mod+k"'),
  }
}

let go = (href: string) => location.assign(href)
/** Goes to a page of this site without loading everything again. */
export const navigate = (href: string) => go(href)

/** What makes a link to a page of this site quick. The browser follows it too, without scripts. */
function followed({ onClick, onPointerEnter, ...props }: LinkProps): LinkProps {
  return {
    ...props,
    onPointerEnter: (event) => {
      onPointerEnter?.(event)
      // By the time it is pressed, the page is here. If not, pressing it tries again.
      loads[clean(props.href)]?.().catch(() => {})
    },
    onClick: (event) => {
      onClick?.(event)
      const elsewhere =
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0
      if (event.defaultPrevented || elsewhere) return
      event.preventDefault()
      navigate(props.href)
    },
  }
}

const isPage = (href: string) => href.startsWith('/') && !/\.\w+$/.test(href)

/** For every `renderLink`. Files and links to elsewhere stay ordinary links. */
export const renderLink: RenderLink = (props) => (
  <a {...(isPage(props.href) ? followed(props) : props)} />
)

export const Link = (props: LinkProps & { [data: `data-${string}`]: string }) => renderLink(props)

const UNDER = { taper: false, swell: 0.6, sag: 5, gap: 6, every: 70 } as const

/** Looks like a button because it is the next step, and is a link because it goes somewhere. */
export function ButtonLink({
  href,
  quiet = false,
  children,
}: {
  href: string
  quiet?: boolean
  children: string
}) {
  const [near, setNear] = useState(false)
  return (
    <Link
      href={href}
      className="dw-button"
      data-variant={quiet ? 'quiet' : 'solid'}
      onPointerEnter={() => setNear(true)}
      onPointerLeave={() => setNear(false)}
      onFocus={() => setNear(true)}
      onBlur={() => setNear(false)}
    >
      <span className="dw-button-label">{children}</span>
      <Wire className="dw-button-wire" signal={near ? 'lit' : 'idle'} options={UNDER} />
    </Link>
  )
}

const placeOf = (state: unknown) =>
  typeof state === 'object' && state && 'y' in state && typeof state.y === 'number'
    ? state.y
    : undefined

/** What a `#` in the address points at. */
function partOf(hash: string) {
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)))
  } catch {
    // Somebody typed a `%` that means nothing.
    return null
  }
}

/** Follows links and the back button. `loading` is true while a page is on its way. */
export function useRouter(first: View) {
  const [view, setView] = useState(first)
  const [loading, setLoading] = useState(false)
  /** Only the last page that was asked for may appear. */
  const asked = useRef(0)
  /** Where to be on the page once it is drawn: a height, or the top or a part of it. */
  const arrive = useRef<{ y: number | undefined } | null>(null)
  const shown = useRef(first.path)

  const show = useCallback(async (address: string, y: number | undefined, before: () => void) => {
    const turn = ++asked.current
    setLoading(true)
    try {
      const next = await open(address)
      if (turn !== asked.current) return
      before()
      arrive.current = { y }
      shown.current = next.path
      setView(next)
    } catch {
      // The site was built again since this page was opened, or the network is gone.
      if (turn === asked.current) location.assign(address)
      return
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    history.scrollRestoration = 'manual'
    const start = placeOf(history.state)
    if (start !== undefined) scrollTo(0, start)
    go = (href) => {
      const url = new URL(href, location.href)
      show(url.pathname, undefined, () => {
        history.replaceState({ y: scrollY }, '')
        history.pushState(null, '', url)
      })
    }
    const keep = () => history.replaceState({ y: scrollY }, '')
    const back = ({ state }: PopStateEvent) => {
      const y = placeOf(state)
      if (clean(location.pathname) !== shown.current)
        return void show(location.pathname, y, () => {})
      // A link to a part of this page, also one in an example that leads nowhere. Whatever else was
      // on its way is no longer wanted.
      asked.current++
      setLoading(false)
      if (y !== undefined) scrollTo(0, y)
      else if (location.hash) partOf(location.hash)?.scrollIntoView()
      else scrollTo(0, 0)
      // A new part of the page has no height to come back to yet.
      keep()
    }
    addEventListener('popstate', back)
    addEventListener('scrollend', keep)
    return () => {
      removeEventListener('popstate', back)
      removeEventListener('scrollend', keep)
    }
  }, [show])

  useEffect(() => {
    document.title = titleOf(view)
    document.querySelector('meta[name="description"]')?.setAttribute('content', view.note)
    document
      .querySelector('link[rel="canonical"]')
      ?.setAttribute('href', new URL(view.path, 'https://dots.0xrnp.in').href)
    if (!arrive.current) return
    const { y } = arrive.current
    arrive.current = null
    const part = y === undefined && partOf(location.hash)
    if (part) part.scrollIntoView()
    else scrollTo(0, y ?? 0)
    // Without a new document, nothing else tells a screen reader that the page is another one.
    const title = document.querySelector<HTMLElement>('main h1')
    if (!title) return
    // Only what can be focused takes the focus.
    title.tabIndex = -1
    title.focus({ preventScroll: true })
  }, [view])

  return { view, loading }
}

export const titleOf = ({ kind, title }: View) =>
  kind === 'home' ? `Dotwork: ${title}` : `${title} · Dotwork`
