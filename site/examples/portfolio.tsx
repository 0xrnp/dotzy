import type { ReactNode } from 'react'
import { Button, Dotwork, dotLook, lineLook, WireGraph } from '../../src'
import { Activity } from '../../src/activity'
import { Experience } from '../../src/experience'
import { Hero } from '../../src/hero'
import { PostList } from '../../src/post-list'
import { ProjectList } from '../../src/project'
import { SiteFooter, SiteHeader, SiteSearch } from '../../src/site-frame'
import { ThemePicker, useSavedTheme } from '../../src/theme-picker'
import { Candlestub } from './candlestub'
import { notes, pages, posts, projects, roles, sections } from './portfolio-content'
import { usePower } from './use-power'
import './portfolio.css'

/** For looking at the page in every look and theme: `?example=portfolio&look=line&theme=nord`. */
const asked = new URLSearchParams(location.search)
const mode = asked.get('mode')
const motion = asked.get('motion')

function Section(props: { id: string; title: string; lead: ReactNode; children: ReactNode }) {
  return (
    <section id={props.id} className="folio-section" aria-labelledby={`${props.id}-title`}>
      <header>
        <h2 id={`${props.id}-title`}>{props.title}</h2>
        <p>{props.lead}</p>
      </header>
      {props.children}
    </section>
  )
}

function Opening() {
  const power = usePower()
  return (
    <Hero
      className="folio-hero"
      data-dark={power.dark || undefined}
      name="wren tallow"
      signal={power.name}
      tagline="I build storage that still tells the truth after the power goes out."
      intro={
        <p>
          Logs, queues and small databases, mostly. By day for a bank, by night for myself. I write
          down what I learn, and what I got wrong first.
        </p>
      }
      live={
        <>
          <p role="status" className="folio-words">
            {power.words}
          </p>
          <WireGraph
            label="What keeps the name lit"
            nodes={power.nodes}
            links={power.links}
            onNodePress={power.press}
          />
        </>
      }
    />
  )
}

export default function Portfolio() {
  const saved = useSavedTheme({
    storageKey: 'dotwork-example-portfolio',
    defaults: {
      theme: asked.get('theme') ?? 'petrol',
      mode: mode === 'light' || mode === 'dark' ? mode : 'system',
    },
  })
  return (
    <Dotwork
      {...saved.provider}
      look={asked.get('look') === 'line' ? lineLook : dotLook}
      motion={motion === 'off' || motion === 'lively' ? motion : 'calm'}
      className="folio"
    >
      <title>Wren Tallow</title>
      <SiteHeader
        links={sections}
        search={<SiteSearch pages={pages} posts={posts} />}
        theme={<ThemePicker {...saved.picker} />}
      />
      <main id="content">
        <Opening />

        <Section
          id="work"
          title="Work"
          lead="Made because I needed them. The first one explains the battery."
        >
          <ProjectList projects={projects} live={<Candlestub />} />
        </Section>

        <Section
          id="writing"
          title="Writing"
          lead="I write to find out what I have not understood yet."
        >
          <PostList posts={posts} searchable />
        </Section>

        <section id="notebook" className="folio-section" aria-labelledby="notebook-title">
          <Activity
            label={<h2 id="notebook-title">Notebook</h2>}
            data={notes}
            end="2026-12-20"
            countText={(count) => (count === 1 ? '1 line' : `${count} lines`)}
            totalText={({ count, active }) =>
              `A line a day, when there is something to say. ${count} lines on ${active} days this year.`
            }
          />
        </section>

        <Section
          id="experience"
          title="Experience"
          lead={
            <>
              Three places that let me near their data.{' '}
              <Button size="small" variant="quiet" onClick={() => print()}>
                Print as a resume
              </Button>
            </>
          }
        >
          <Experience roles={roles} />
        </Section>
      </main>
      <SiteFooter
        links={[
          { label: 'wren@tallow.example', href: 'mailto:wren@tallow.example' },
          { label: 'all components', href: '#components' },
        ]}
      >
        <p>
          Wren Tallow is made up, and so are the projects, the places and the numbers. The page is
          made of Dotwork and nothing else.
        </p>
      </SiteFooter>
    </Dotwork>
  )
}
