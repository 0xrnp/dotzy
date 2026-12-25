import { pages } from 'virtual:dotwork/pages'
import { useState } from 'react'
import { CodeTabs, Hero, List, type Signal, Wire, WireGraph } from '../src'
import agentRun from '../src/agent-run/agent-run.demo'
import button from '../src/button/button.demo'
import chart from '../src/chart/chart.demo'
import dotMap from '../src/dot-map/dot-map.demo'
import { groups, idOf } from './overview'
import { ReleaseNote } from './release-note'
import { ButtonLink, Link, renderLink } from './router'

/** Real examples from the pages they lead to. */
const SHOWN = [
  { title: 'Buttons that show their work', slug: 'button', demo: button },
  { title: 'Agents and their tools', slug: 'agent-run', demo: agentRun },
  { title: 'Charts', slug: 'chart', demo: chart },
  { title: 'A map made of dots', slug: 'dot-map', demo: dotMap },
]

const SIGNALS: { signal: Signal; means: string }[] = [
  { signal: 'live', means: 'It works, and goes on working' },
  { signal: 'busy', means: 'Work is happening now' },
  { signal: 'done', means: 'Finished well' },
  { signal: 'strained', means: 'It works, but badly' },
  { signal: 'failed', means: 'It broke here' },
  { signal: 'open', means: 'Not connected, on purpose' },
]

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

export function Home() {
  const guides = pages.filter(({ kind }) => kind === 'guide')
  return (
    <div className="www-page www-home">
      <Hero
        name="dotwork"
        tagline="React components drawn with dots"
        intro="A dotted wire runs under everything you can use. It flows when things work, runs while they load, frays under strain and breaks when they fail."
        actions={
          <>
            <ButtonLink href="/components">See the components</ButtonLink>
            <ButtonLink href="/guides/install" quiet>
              Install it
            </ButtonLink>
          </>
        }
        live={<Failure />}
      />
      <CodeTabs
        group="install"
        label="Ways to install"
        items={[
          { label: 'Package', code: 'npm install dotwork', lang: 'sh' },
          {
            label: 'Copy the source',
            code: 'npx shadcn@latest add https://dots.0xrnp.in/r/button.json',
            lang: 'sh',
          },
        ]}
      />
      <ReleaseNote />
      <section>
        <h2>One wire, every state</h2>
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
      </section>
      {SHOWN.map(({ title, slug, demo: { Demo } }) => (
        <section key={slug}>
          <h2>
            <Link href={`/components/${slug}`} className="www-link">
              {title}
            </Link>
          </h2>
          <div className="www-demo">
            <Demo />
          </div>
        </section>
      ))}
      <section>
        <h2>{groups.reduce((sum, { found }) => sum + found.length, 0)} pages of components</h2>
        <List
          items={groups.map(({ group, found }) => ({
            id: group,
            href: `/components#${idOf(group)}`,
            title: group,
            description: found.map(({ title }) => title).join(', '),
          }))}
          renderLink={renderLink}
        />
      </section>
      <section>
        <h2>Guides</h2>
        <List
          items={guides.map(({ href, title, note }) => ({
            id: href,
            href,
            title,
            description: note,
          }))}
          renderLink={renderLink}
        />
      </section>
    </div>
  )
}
