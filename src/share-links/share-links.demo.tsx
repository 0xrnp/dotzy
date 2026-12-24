import type { Demo } from '../../site/demo'
import { ShareLinks, type ShareTarget } from '.'

const enc = encodeURIComponent
const targets: ShareTarget[] = [
  { name: 'Mail', href: (url, title) => `mailto:?subject=${enc(title)}&body=${enc(url)}` },
  {
    name: 'Corkboard',
    href: (url, title) => `https://corkboard.example/pin?u=${enc(url)}&t=${enc(title)}`,
  },
  { name: 'Read later', href: (url) => `https://later.example/add?url=${enc(url)}` },
]

export default {
  title: 'ShareLinks',
  order: 133.2,
  note: 'Copies the link, opens the share sheet of the system where there is one, and links to the rest. Nothing is loaded from anywhere.',
  code: '<ShareLinks targets={[{ name: "Read later", href: (url) => later + encodeURIComponent(url) }]} />',
  Demo: () => (
    <div style={{ display: 'grid', gap: 36, width: '100%' }}>
      <ShareLinks title="Write it down before you do it" targets={targets} />
      <ShareLinks label="Pass it on" />
    </div>
  ),
} satisfies Demo
