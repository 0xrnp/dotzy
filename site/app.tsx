import { lazy, Suspense, useEffect, useState } from 'react'
import {
  Accordion,
  Dotwork,
  dotLook,
  lineLook,
  type Mode,
  type Motion,
  SegmentedControl,
  Select,
  type SitePage,
  SiteSearch,
  type ThemeName,
  themeNames,
} from '../src'
import type { Demo } from './demo'
import './site.css'

const demos = Object.values(
  import.meta.glob<Demo>('../src/*/*.demo.tsx', { eager: true, import: 'default' }),
).sort((a, b) => a.order - b.order)

/** By the first `order` of each. */
const GROUPS: [from: number, name: string][] = [
  [0, 'Wires and buttons'],
  [10, 'Forms'],
  [20, 'Layers and messages'],
  [32, 'Data'],
  [40, 'Data'],
  [41, 'Forms'],
  [60, 'Finding your way'],
  [70, 'Showing things'],
  [90, 'Data'],
  [92, 'Writing'],
  [93, 'Data'],
  [100, 'AI and tools'],
  [110, 'Explaining'],
  [120, 'Writing'],
  [130, 'Your own site'],
]
const idOf = (title: string) => `c-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
const pages = demos.map(
  ({ title, order, note }): SitePage => ({
    title,
    href: `#${idOf(title)}`,
    group: GROUPS.findLast(([from]) => from <= order)?.[1],
    keywords: [note],
  }),
)
const groups = [...new Set(pages.map(({ group }) => group))].map((name) => ({
  name,
  found: pages.filter(({ group }) => group === name),
}))

const looks = { dot: dotLook, line: lineLook }
type LookName = keyof typeof looks

const choices = {
  look: ['dot', 'line'] as LookName[],
  theme: [...themeNames] as ThemeName[],
  mode: ['dark', 'light', 'system'] as Mode[],
  motion: ['calm', 'lively', 'off'] as Motion[],
}
const options = <T extends string>(values: readonly T[]) =>
  values.map((value) => ({ value, label: value.replace('-', ' ') }))

/** Kept in the address, so a link opens the site the way you see it. */
function useChoice<K extends keyof typeof choices>(key: K) {
  type Value = (typeof choices)[K][number]
  const allowed: readonly Value[] = choices[key]
  const [value, setValue] = useState<Value>(() => {
    const asked = new URLSearchParams(location.search).get(key)
    return allowed.find((option) => option === asked) ?? (allowed[0] as Value)
  })
  useEffect(() => {
    // Some embedded pages may not change their address. The choice still works there.
    try {
      const url = new URL(location.href)
      url.searchParams.set(key, value)
      history.replaceState(null, '', url)
    } catch {}
  }, [key, value])
  return [value, setValue] as const
}

const Portfolio = lazy(() => import('./examples/portfolio'))

/** After `#`, because that is all of an address that an embedded page can read. */
const isPortfolio = () =>
  location.hash === '#portfolio' ||
  new URLSearchParams(location.search).get('example') === 'portfolio'

export function App() {
  const [portfolio, setPortfolio] = useState(isPortfolio)
  useEffect(() => {
    const follow = () => {
      // Any other name is a place on the page that is already open.
      if (!['', '#portfolio', '#components'].includes(location.hash)) return
      setPortfolio(isPortfolio())
      scrollTo(0, 0)
    }
    addEventListener('hashchange', follow)
    return () => removeEventListener('hashchange', follow)
  }, [])
  if (!portfolio) return <Gallery />
  return (
    <Suspense fallback={null}>
      <Portfolio />
    </Suspense>
  )
}

function Gallery() {
  const [look, setLook] = useChoice('look')
  const [theme, setTheme] = useChoice('theme')
  const [mode, setMode] = useChoice('mode')
  const [motion, setMotion] = useChoice('motion')
  // The browser looked for it before there was anything on the page.
  useEffect(() => document.getElementById(location.hash.slice(1))?.scrollIntoView(), [])
  return (
    <Dotwork look={looks[look]} theme={theme} mode={mode} motion={motion} className="site">
      <header>
        <div className="title">
          <h1>dotwork</h1>
          <SiteSearch
            pages={pages}
            label="Find a component"
            placeholder="Name or use"
            // The demo of Command has Cmd K.
            hotkey={null}
          />
        </div>
        <p>
          React components drawn with dots. A wire shows every state: it flows, runs, frays or
          breaks. Here is <a href="#portfolio">a whole page made of them</a>.
        </p>
        <div className="controls">
          <SegmentedControl
            label="look"
            options={options(choices.look)}
            value={look}
            onValueChange={setLook}
          />
          <Select
            label="theme"
            options={options(choices.theme)}
            value={theme}
            onValueChange={setTheme}
          />
          <SegmentedControl
            label="mode"
            options={options(choices.mode)}
            value={mode}
            onValueChange={setMode}
          />
          <SegmentedControl
            label="motion"
            options={options(choices.motion)}
            value={motion}
            onValueChange={setMotion}
          />
        </div>
        <Accordion
          items={[
            {
              value: 'all',
              title: `All ${demos.length}, by what they are for`,
              content: (
                <dl className="index">
                  {groups.map(({ name, found }) => (
                    <div key={name}>
                      <dt>{name}</dt>
                      <dd>
                        {found.map(({ title, href }) => (
                          <a key={href} href={href}>
                            {title}
                          </a>
                        ))}
                      </dd>
                    </div>
                  ))}
                </dl>
              ),
            },
          ]}
        />
      </header>
      <main>
        {demos.map(({ title, note, code, wide, Demo }) => (
          <section key={title} id={idOf(title)} data-wide={wide || undefined}>
            <h2>{title}</h2>
            <p>{note}</p>
            <div className="demo">
              <Demo />
            </div>
            <pre>{code}</pre>
          </section>
        ))}
      </main>
    </Dotwork>
  )
}
