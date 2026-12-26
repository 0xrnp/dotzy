import type { Demo } from '../../site/demo'
import { DotGalaxy, type DotGalaxyStar } from '.'

const first = ['Asha', 'Bruno', 'Chidi', 'Dagny', 'Emeka', 'Farah', 'Goran', 'Hana', 'Ivo', 'Jaya']
const last = ['Okafor', 'Lindqvist', 'Rao', 'Moreau', 'Tanaka', 'Silva', 'Novak', 'Haddad', 'Berg']
const parts = [
  'the parser',
  'the docs',
  'the Welsh translation',
  'the map',
  'a crash on old phones',
]

/** Four hundred people who sent a change to a small project, the first one in the middle. */
const people: DotGalaxyStar[] = Array.from({ length: 400 }, (_, i) => {
  const changes = 1 + ((i * i * 7 + i * 13) % 23) * (i % 11 === 0 ? 9 : 1)
  return {
    id: `${i}`,
    name: `${first[i % 10]} ${last[(i * 7 + Math.floor(i / 10)) % 9]}`,
    size: 0.7 + changes / 18,
    color: changes > 60 ? 'good' : undefined,
    content: `${changes} ${changes === 1 ? 'change' : 'changes'}, most of them to ${parts[i % 5]}.`,
  }
})

function DotGalaxyDemo() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 48, width: '100%' }}>
      <DotGalaxy />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px 48px' }}>
        <div style={{ flex: '1 1 240px' }}>
          <h3 style={{ margin: 0, fontSize: 'clamp(26px, 3vw, 36px)', lineHeight: 1.15 }}>
            Four hundred people made this
          </h3>
          <p style={{ margin: '14px 0 0', color: 'var(--dz-quiet)' }}>
            Everyone who sent a change to Lantern is a star. The oldest are in the middle, and the
            green ones sent more than sixty.
          </p>
        </div>
        <DotGalaxy
          label="People who made Lantern"
          starsLabel="People"
          stars={people}
          arms={3}
          style={{ flex: '2 1 min(100%, 460px)' }}
        />
      </div>
    </div>
  )
}

export default {
  title: 'DotGalaxy',
  order: 148.2,
  wide: true,
  note: 'A spiral galaxy whose stars run through its arms, without a single prop. Or make each star a person, a commit or a post, and find it by pointer or by name.',
  code: "<DotGalaxy />\n<DotGalaxy stars={[{ id: 'asha', name: 'Asha Rao', size: 3, content: '61 changes' }]} />",
  Demo: DotGalaxyDemo,
} satisfies Demo
