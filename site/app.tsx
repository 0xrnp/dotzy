import { useState } from 'react'
import { lineLook, type Motion, type ThemeName, Wirework, wireLook } from '../src'
import type { Demo } from './demo'
import './site.css'

const demos = Object.values(
  import.meta.glob<Demo>('../src/*/*.demo.tsx', { eager: true, import: 'default' }),
).sort((a, b) => a.order - b.order)

const looks = { wire: wireLook, line: lineLook }
const themes: ThemeName[] = ['night', 'paper', 'petrol']
const motions: Motion[] = ['calm', 'lively', 'off']

function Choice<T extends string>(props: {
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <fieldset className="choices">
      <legend>{props.label}</legend>
      {props.options.map((option) => (
        <label key={option}>
          <input
            type="radio"
            name={props.label}
            checked={option === props.value}
            onChange={() => props.onChange(option)}
          />
          {option}
        </label>
      ))}
    </fieldset>
  )
}

export function App() {
  const [look, setLook] = useState<keyof typeof looks>('wire')
  const [theme, setTheme] = useState<ThemeName>('night')
  const [motion, setMotion] = useState<Motion>('calm')
  return (
    <Wirework look={looks[look]} theme={theme} motion={motion} className="site">
      <header>
        <h1>wirework</h1>
        <p>React components whose states are drawn as wires. Swap the look, keep the behaviour.</p>
        <div className="controls">
          <Choice
            label="look"
            options={Object.keys(looks) as (keyof typeof looks)[]}
            value={look}
            onChange={setLook}
          />
          <Choice label="theme" options={themes} value={theme} onChange={setTheme} />
          <Choice label="motion" options={motions} value={motion} onChange={setMotion} />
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
