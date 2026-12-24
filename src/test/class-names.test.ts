import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const folders = readdirSync('src', { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !['engine', 'look', 'test'].includes(entry.name))
  .map(({ name }) => {
    const files = readdirSync(`src/${name}`).filter((file) => !/\.(test|demo)\./.test(file))
    const text = (end: string) =>
      files
        .filter((file) => file.endsWith(end))
        .map((file) => readFileSync(`src/${name}/${file}`, 'utf8'))
        .join('\n')
    return {
      name,
      classes: new Set([...text('.css').matchAll(/\.(ww-[a-z0-9-]+)/g)].map(([, found]) => found)),
      code: text('.tsx') + text('.ts'),
    }
  })

it('has no class name that two unrelated components style', () => {
  const clashes = folders.flatMap((one, i) =>
    folders.slice(i + 1).flatMap((other) => {
      // Styling a component you build on is fine.
      const related =
        one.code.includes(`'../${other.name}`) || other.code.includes(`'../${one.name}`)
      if (related) return []
      // So is styling a third one that both build on, such as Field.
      const shared = folders.filter(
        ({ name }) => one.code.includes(`'../${name}`) && other.code.includes(`'../${name}`),
      )
      return [...one.classes]
        .filter(
          (name) => other.classes.has(name) && !shared.some(({ classes }) => classes.has(name)),
        )
        .map((name) => `${name}: ${one.name} and ${other.name}`)
    }),
  )
  expect(clashes).toEqual([])
})
