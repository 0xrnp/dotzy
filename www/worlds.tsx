import { Multiverse, type MultiverseUniverse, type Tone } from '../src'
import { groups, idOf } from './overview'
import { Link } from './router'

/** The colours of the theme that tell things apart, so the picture changes with the site. */
const TONES: readonly Tone[] = ['accent', 'series2', 'series3', 'series4', 'series5']
/** Links that fit beside a world without scrolling. */
const SHOWN = 8

const most = Math.max(...groups.map(({ found }) => found.length))

const worlds = groups.map(
  ({ group, found }, i): MultiverseUniverse => ({
    id: idOf(group),
    name: group,
    color: TONES[i % TONES.length],
    // A name needs room, so the smallest group is not tiny.
    size: 0.8 + 0.8 * Math.sqrt(found.length / most),
    content: (
      <ul className="www-world">
        {found.slice(0, SHOWN).map(({ href, title }) => (
          <li key={href}>
            <Link href={href} className="www-link">
              {title}
            </Link>
          </li>
        ))}
        {found.length > SHOWN ? (
          <li>
            <Link href={`/components#${idOf(group)}`} className="www-link">
              All {found.length}
            </Link>
          </li>
        ) : null}
      </ul>
    ),
  }),
)

/** The library as a multiverse: every group of components is a world, and going in lists it. */
export const Worlds = () => (
  <Multiverse className="www-worlds" label="Groups of components" universes={worlds} />
)
