import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const NAMES = /(?<![\w-])dz-[a-z0-9-]*[a-z0-9]/g
const FIRST = /(?:^|[,{}])\s*\.(dz-[a-z0-9-]*[a-z0-9])/g

const folders = readdirSync('src', { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !['engine', 'look', 'test'].includes(entry.name))
  .map(({ name }) => {
    const code = readdirSync(`src/${name}`)
      .filter((file) => /\.tsx?$/.test(file) && !/\.(test|demo)\./.test(file))
      .map((file) => readFileSync(`src/${name}/${file}`, 'utf8'))
      .join('\n')
    const styles = readdirSync(`src/${name}`)
      .filter((file) => file.endsWith('.css'))
      .map((file) => readFileSync(`src/${name}/${file}`, 'utf8'))
      .join('\n')
    const classes = new Set(code.match(NAMES))
    // The names a rule begins with. Inside a component's own box it may change a shared one.
    const styled = new Set(Array.from(styles.matchAll(FIRST), ([, first]) => first))
    const used = new Set(Array.from(code.matchAll(/'\.\.\/([\w-]+)/g), ([, folder]) => folder))
    return { name, classes, styled, uses: (other: string) => used.has(other) }
  })

/** Shared by all, from `src/look/tokens.css`. */
const COMMON = new Set(['dz-hidden', 'dz-fill', 'dz-syntax', 'dz-pick'])

it('has no class name that two unrelated components give out', () => {
  const clashes = folders.flatMap((one, i) =>
    folders.slice(i + 1).flatMap((other) => {
      if (one.uses(other.name) || other.uses(one.name)) return []
      const shared = folders.filter(({ name }) => one.uses(name) && other.uses(name))
      return [...one.classes]
        .filter((name) => other.classes.has(name) && !COMMON.has(name))
        .filter((name) => !shared.some(({ classes }) => classes.has(name)))
        .map((name) => `${name}: ${one.name} and ${other.name}`)
    }),
  )
  expect(clashes).toEqual([])
})

// Without this, adding a name to the list above would hide the clash it was meant to find.
it('leaves the look of a shared name to the tokens', () => {
  const restyled = folders.flatMap(({ name, styled }) =>
    [...COMMON].filter((shared) => styled.has(shared)).map((shared) => `${shared}: ${name}`),
  )
  expect(restyled).toEqual([])
})
