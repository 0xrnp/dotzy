import { pages } from 'virtual:dotzy/pages'
import { Fragment, useEffect, useRef } from 'react'
import {
  createSidebarHandle,
  Dotzy,
  Sidebar,
  SidebarTrigger,
  SiteFooter,
  SiteHeader,
  type SitePage,
  SiteSearch,
  savedThemeScript,
  ThemePicker,
  useSavedTheme,
  Wire,
} from '../src'
import { Icon } from '../src/look/icon'
import { RELEASED } from './released'
import { byGroup, navigate, renderLink, useRouter, type View } from './router'
import './www.css'

const REPOSITORY = 'https://github.com/0xrnp/dotzy'
const LINKS = [
  { label: 'Components', href: '/components' },
  { label: 'Guides', href: '/guides' },
  { label: 'What’s new', href: '/guides/whats-new' },
  ...(RELEASED ? [{ label: 'GitHub', href: REPOSITORY }] : []),
]
const HEADER_WIRE = { taper: false, swell: 0.4, glow: 0, every: 90 } as const

const drawer = createSidebarHandle('(max-width: 899px)')
const groups = byGroup.map(({ group, found }) => ({
  label: group,
  items: found.map(({ title, href }) => ({ label: title, href })),
}))
const searched = pages.map(
  ({ title, href, group, note, words }): SitePage => ({
    title,
    href,
    group,
    keywords: [...words, note],
  }),
)

/** The frame around every page. */
export function App({ first }: { first: View }) {
  const saved = useSavedTheme()
  const { theme, mode } = saved
  useEffect(() => {
    // What is behind the page: the scrollbar, and where it is pulled past its end.
    const { dataset } = document.documentElement
    dataset.dzTheme = theme
    dataset.dzMode = mode
  }, [theme, mode])
  const { view, loading } = useRouter(first)
  const hasSidebar = view.kind !== 'home' && view.kind !== 'missing'
  // One file answers every wrong address, so it cannot know which part of the site was asked for.
  const section =
    view.kind === 'missing'
      ? undefined
      : LINKS.findLast(({ href }) => view.path.startsWith(href))?.href
  const search = (
    <SiteSearch
      pages={searched}
      onNavigate={navigate}
      placeholder="A component, a prop or a guide"
      {...(view.takesKey ? { hotkey: null } : {})}
    />
  )
  return (
    <Dotzy {...saved.provider} className="www">
      <script>{savedThemeScript()}</script>
      <SiteHeader
        className="www-header"
        name="dotzy"
        links={LINKS}
        current={section}
        renderLink={renderLink}
        search={search}
        theme={<ThemePicker {...saved.picker} />}
      />
      <Wire className="www-line" signal={loading ? 'busy' : 'idle'} options={HEADER_WIRE} />
      <div className="www-body" data-sidebar={hasSidebar || undefined}>
        {hasSidebar ? <Side current={view.path} /> : null}
        <main id="content">
          <Fragment key={view.path}>{view.page}</Fragment>
        </main>
      </div>
      <SiteFooter
        className="www-footer"
        renderLink={renderLink}
        links={[
          { label: 'For agents: llms.txt', href: '/llms.txt' },
          ...(RELEASED ? [{ label: 'Source', href: REPOSITORY }] : []),
        ]}
      >
        Dotzy is free to use, under the MIT license.
      </SiteFooter>
    </Dotzy>
  )
}

/** Beside the page, or in a drawer where there is no room. */
function Side({ current }: { current: string }) {
  const box = useRef<HTMLDivElement>(null)
  // The list is long, and the page that is open should be in sight.
  useEffect(() => {
    const link = box.current?.querySelector(`[href="${current}"]`)
    if (!box.current || !link) return
    const outer = box.current.getBoundingClientRect()
    const inner = link.getBoundingClientRect()
    if (inner.top < outer.top || inner.bottom > outer.bottom)
      box.current.scrollTop += inner.top - outer.top - outer.height / 3
  }, [current])
  return (
    <>
      <SidebarTrigger handle={drawer} className="www-open">
        <Icon name="menu" />
        All pages
      </SidebarTrigger>
      <div ref={box} className="www-side">
        <Sidebar
          items={groups}
          current={current}
          renderLink={renderLink}
          handle={drawer}
          label="All pages"
        />
      </div>
    </>
  )
}
