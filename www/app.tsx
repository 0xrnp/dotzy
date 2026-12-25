import { pages } from 'virtual:dotwork/pages'
import { useEffect, useRef } from 'react'
import {
  createSidebarHandle,
  Dotwork,
  NotFound,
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
import { ComponentPage } from './component-page'
import { GuidePage } from './guide-page'
import { Home } from './home'
import { ComponentsPage, GuidesPage } from './overview'
import { byGroup, navigate, renderLink, useRouter, type View } from './router'
import './www.css'

const REPOSITORY = 'https://github.com/0xrnp/dotwork'
const LINKS = [
  { label: 'Components', href: '/components' },
  { label: 'Guides', href: '/guides' },
  { label: 'GitHub', href: REPOSITORY },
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
  const { view, loading } = useRouter(first)
  const hasSidebar = view.kind !== 'home' && view.kind !== 'missing'
  // An example on the page may listen for the same keys.
  const taken = view.kind === 'component' && /hotkey="mod\+k"/.test(view.info.example)
  const search = (
    <SiteSearch
      pages={searched}
      onNavigate={navigate}
      placeholder="A component, a prop or a guide"
      {...(taken ? { hotkey: null } : {})}
    />
  )
  return (
    <Dotwork {...saved.provider} className="www">
      <script>{savedThemeScript()}</script>
      <SiteHeader
        className="www-header"
        name="dotwork"
        links={LINKS}
        current={LINKS.find(({ href }) => view.path.startsWith(href))?.href}
        renderLink={renderLink}
        search={search}
        theme={<ThemePicker {...saved.picker} />}
      />
      <Wire className="www-line" signal={loading ? 'busy' : 'idle'} options={HEADER_WIRE} />
      <div className="www-body" data-sidebar={hasSidebar || undefined}>
        {hasSidebar ? <Side current={view.path} /> : null}
        <main id="content">
          <Page key={view.path} view={view} />
        </main>
      </div>
      <SiteFooter
        className="www-footer"
        renderLink={renderLink}
        links={[
          { label: 'For agents: llms.txt', href: '/llms.txt' },
          { label: 'Source', href: REPOSITORY },
        ]}
      >
        Dotwork is free to use, under the MIT license.
      </SiteFooter>
    </Dotwork>
  )
}

function Page({ view }: { view: View }) {
  switch (view.kind) {
    case 'home':
      return <Home />
    case 'components':
      return <ComponentsPage />
    case 'guides':
      return <GuidesPage />
    case 'component':
      return <ComponentPage {...view} />
    case 'guide':
      return <GuidePage {...view} />
    case 'missing':
      return <NotFound renderLink={renderLink} />
  }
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
