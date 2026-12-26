import { pages } from 'virtual:dotzy/pages'
import { type ReactNode, useState } from 'react'
import { BlackHole, CodeTabs, Hero, type Signal, Wire, WireGraph } from '../src'
import { groups, idOf } from './overview'
import { ReleaseNote } from './release-note'
import { ButtonLink, Link } from './router'
import { ThemeStrip } from './theme-strip'
import { Workbench } from './workbench'
import { Worlds } from './worlds'
import './home.css'

const SIGNALS: { signal: Signal; means: string }[] = [
  { signal: 'live', means: 'It works, and goes on working' },
  { signal: 'busy', means: 'Work is happening now' },
  { signal: 'done', means: 'Finished well' },
  { signal: 'strained', means: 'It works, but badly' },
  { signal: 'failed', means: 'It broke here' },
  { signal: 'open', means: 'Not connected, on purpose' },
]

/** The guides that most people need first. */
const FIRST_GUIDES = ['getting-started', 'theming', 'forms', 'agents']
const guides = FIRST_GUIDES.flatMap((slug) =>
  pages.filter(({ href }) => href === `/guides/${slug}`),
)
const count = groups.reduce((sum, { found }) => sum + found.length, 0)

/** A part that fails takes the ones after it along. */
function Failure() {
  const [cut, setCut] = useState(false)
  const after: Signal = cut ? 'down' : 'live'
  return (
    <div className="www-failure">
      <WireGraph
        label="What the shop needs"
        nodes={[
          { id: 'orders', label: 'orders', signal: 'live', disabled: true },
          { id: 'database', label: 'database', signal: cut ? 'failed' : 'live' },
          { id: 'shop', label: 'shop', signal: after, disabled: true },
        ]}
        links={[
          { from: 'orders', to: 'shop', signal: 'live' },
          { from: 'database', to: 'shop', signal: cut ? 'failed' : 'live' },
        ]}
        onNodePress={() => setCut(!cut)}
      />
      <p role="status">
        {cut ? 'The shop is down. Press the database again.' : 'Press the database to break it.'}
      </p>
    </div>
  )
}

/** A part of the page: what it is about, and the thing itself. */
function Part({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) {
  return (
    <section className="www-part">
      <header>
        <h2 className="www-part-title">{title}</h2>
        <p className="www-part-text">{text}</p>
      </header>
      {children}
    </section>
  )
}

export function Home() {
  return (
    <div className="www-home">
      <div className="www-first">
        <Hero
          name="dotzy"
          tagline="React components drawn with dots"
          intro={`${count} of them, for tools, dashboards, AI apps and your own site. Each group is a world: press one to go in.`}
          actions={
            <>
              <ButtonLink href="/components">See the components</ButtonLink>
              <ButtonLink href="/guides/install" quiet>
                Install it
              </ButtonLink>
            </>
          }
        />
        <Worlds />
      </div>

      <Part
        title="A wire says what is going on"
        text="It runs under everything you can use and between everything that is connected, so nobody has to read a log to see where it broke."
      >
        <div className="www-idea">
          <Failure />
          <dl className="www-signals">
            {SIGNALS.map(({ signal, means }) => (
              <div key={signal}>
                <dt>{signal}</dt>
                <dd>
                  <Wire signal={signal} />
                  {means}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </Part>

      <Part
        title="Made for work"
        text="These are the real components with made-up data. Use them here, or follow a name to its page."
      >
        <Workbench />
      </Part>

      <Part
        title="One theme, everywhere"
        text="Press one and this whole site changes. Your own colours take one line, and each scheme has a light and a dark side."
      >
        <ThemeStrip />
      </Part>

      <Part
        title="And some for wonder"
        text={
          <>
            Drag the black hole to turn it, or press to throw a star at it. There is more in{' '}
            <Link href="/components#space" className="www-link">
              Space
            </Link>{' '}
            and{' '}
            <Link href="/components#made-of-dots" className="www-link">
              Made of dots
            </Link>
            .
          </>
        }
      >
        <BlackHole className="www-hole" />
      </Part>

      <Part
        title="Start here"
        text="Install the package, or copy the source of one component and make it yours."
      >
        <div className="www-start">
          <div>
            <CodeTabs
              group="install"
              label="Ways to install"
              items={[
                { label: 'Package', code: 'npm install @0xrnp/dotzy', lang: 'sh' },
                {
                  label: 'Copy the source',
                  code: 'npx shadcn@latest add https://dotzy.0xrnp.in/r/button.json',
                  lang: 'sh',
                },
              ]}
            />
            <ReleaseNote />
          </div>
          <ul>
            {guides.map(({ href, title, note }) => (
              <li key={href}>
                <Link href={href} className="www-link">
                  {title}
                </Link>
                <p>{note}</p>
              </li>
            ))}
          </ul>
        </div>
      </Part>

      <Part title="Everything" text={`${count} pages, each with a live example and every prop.`}>
        <ul className="www-index">
          {groups.map(({ group, found }) => (
            <li key={group}>
              <Link href={`/components#${idOf(group)}`} className="www-link">
                {group}
              </Link>
              <span>{found.length}</span>
            </li>
          ))}
        </ul>
      </Part>
    </div>
  )
}
