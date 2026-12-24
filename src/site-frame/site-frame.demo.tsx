import { useState } from 'react'
import type { Demo } from '../../site/demo'
import type { Post } from '../post-list'
import { type ThemeChoice, ThemePicker } from '../theme-picker'
import { SiteFooter, SiteHeader, type SitePage, SiteSearch } from '.'

const pages: SitePage[] = [
  { title: 'Work', href: '#work', group: 'Pages' },
  { title: 'About', href: '#about', group: 'Pages', keywords: ['contact', 'mail'] },
]
const posts: Post[] = [
  {
    title: 'What a torn write looks like',
    href: '#torn-write',
    date: '2026-11-02',
    tags: ['storage'],
  },
  { title: 'Naming things after birds', href: '#birds', date: '2025-03-08', tags: ['teams'] },
]
const links = [
  { label: 'Work', href: '#work' },
  { label: 'Writing', href: '#writing' },
  { label: 'About', href: '#about' },
]

function Page({ id }: { id: string }) {
  const [found, setFound] = useState('')
  const [theme, setTheme] = useState<ThemeChoice>({ theme: 'ink', mode: 'dark' })
  return (
    <div>
      <SiteHeader
        name="Ines Vantwater"
        homeHref="#home"
        links={links}
        current="#writing"
        contentId={id}
        search={<SiteSearch pages={pages} posts={posts} hotkey={null} onNavigate={setFound} />}
        theme={<ThemePicker value={theme} onValueChange={setTheme} />}
      />
      <div id={id} style={{ padding: '24px 0 32px' }}>
        {found
          ? `The search would go to ${found}.`
          : 'The first Tab on a page finds a link that skips the header.'}
      </div>
      <SiteFooter links={[{ label: 'Feed', href: '#feed' }]}>
        Written by hand, on a train.
      </SiteFooter>
    </div>
  )
}

export default {
  title: 'SiteHeader, SiteSearch and SiteFooter',
  order: 136,
  wide: true,
  note: 'The frame around a site, once with room and once without. Then the links and the theme move into a menu, and search stays.',
  code: `<SiteHeader name="Ines" links={links} search={<SiteSearch posts={posts} />} theme={<ThemePicker {...saved.picker} />} />
<main id="content">…</main>
<SiteFooter links={links}>Written by hand.</SiteFooter>`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 48, width: '100%' }}>
      <Page id="frame-wide" />
      <div style={{ maxWidth: 360 }}>
        <Page id="frame-narrow" />
      </div>
    </div>
  ),
} satisfies Demo
