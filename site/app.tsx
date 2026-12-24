import { lazy, Suspense, useEffect, useState } from 'react'
import {
  lineLook,
  type Mode,
  type Motion,
  SegmentedControl,
  Select,
  type ThemeName,
  themeNames,
  Wirework,
  wireLook,
} from '../src'
import type { Demo } from './demo'
import './site.css'

const demos = Object.values(
  import.meta.glob<Demo>('../src/*/*.demo.tsx', { eager: true, import: 'default' }),
).sort((a, b) => a.order - b.order)

const looks = { wire: wireLook, line: lineLook }
type LookName = keyof typeof looks

const choices = {
  look: ['wire', 'line'] as LookName[],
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

export function App() {
  if (new URLSearchParams(location.search).get('example') !== 'portfolio') return <Gallery />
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
  return (
    <Wirework look={looks[look]} theme={theme} mode={mode} motion={motion} className="site">
      <header>
        <h1>wirework</h1>
        <p>React components whose states are drawn as wires. Swap the look, keep the behaviour.</p>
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
      </header>
      <main>
        {demos.map(({ title, note, code, wide, Demo }) => (
          <section key={title} data-wide={wide || undefined}>
            <h2>{title}</h2>
            <p>{note}</p>
            <div className="demo">
              <Demo />
            </div>
            <pre>{code}</pre>
          </section>
        ))}
      </main>
    </Wirework>
  )
}
