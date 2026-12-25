import type { Demo } from '../../site/demo'
import { type SitePage, SiteSearch } from '../site-frame'
import { NotFound } from '.'

const pages: SitePage[] = [
  { title: 'Work', href: '#work' },
  { title: 'Writing', href: '#writing' },
  { title: 'About Ines', href: '#about', keywords: ['contact', 'mail'] },
]

export default {
  title: 'NotFound',
  order: 150.3,
  note: 'A page for an address that leads nowhere, with a way home and a game.',
  code: `<NotFound search={<SiteSearch pages={pages} />} />`,
  wide: true,
  Demo: () => (
    <NotFound
      headingLevel={3}
      homeHref="#home"
      search={<SiteSearch pages={pages} hotkey={null} />}
    />
  ),
} satisfies Demo
