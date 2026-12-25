import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// A typed arrow or tick has another shape and height on every computer. `Icon` and `Dots` do not.
it('draws its signs instead of typing them', () => {
  const typed = globSync('src/**/*.{ts,tsx,css}')
    .filter((file) => !/\.(test|demo)\./.test(file))
    .flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/[✓✔✗✘✕✖▾▸▴◂›‹»«●◐○☰⋯⌕]/g)].map(
        ([sign]) => `${sign} in ${file}`,
      ),
    )
  expect(typed).toEqual([])
})
