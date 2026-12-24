import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const folders = readdirSync('src', { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !['engine', 'look', 'test'].includes(entry.name))
  .map(({ name }) => {
    const code = readdirSync(`src/${name}`)
      .filter((file) => /\.tsx?$/.test(file) && !/\.(test|demo)\./.test(file))
      .map((file) => readFileSync(`src/${name}/${file}`, 'utf8'))
      .join('\n')
    const classes = new Set(code.match(/(?<![\w-])ww-[a-z0-9-]*[a-z0-9]/g))
    return { name, code, classes, uses: (other: string) => code.includes(`'../${other}`) }
  })

/** Shared by all, from `src/look/tokens.css`. */
const COMMON = new Set(['ww-hidden', 'ww-fill', 'ww-syntax'])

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
