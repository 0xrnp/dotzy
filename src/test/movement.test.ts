import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// The presets become 0s with `motion="off"` and for visitors who asked for less movement. A time of
// a component's own does not, and then something still moves.
it('takes every time from the movement presets', () => {
  const own = globSync('src/**/*.css')
    .filter((file) => file !== 'src/look/tokens.css')
    .flatMap((file) => {
      // Something that never ends has no preset, so it has to say itself when it stops.
      const css = readFileSync(file, 'utf8')
      const stops = css.includes('[data-dz-motion="off"]')
      return [...css.matchAll(/(?:transition|animation)[\w-]*:[^;]*;/g)]
        .map(([rule]) => rule)
        .filter((rule) => /(?<![\w.])(?!0m?s)[\d.]+m?s\b/.test(rule))
        .filter((rule) => !(rule.includes('infinite') && stops))
        .map((rule) => `${file}: ${rule}`)
    })
  expect(own).toEqual([])
})
