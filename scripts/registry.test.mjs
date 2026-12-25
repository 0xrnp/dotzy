// Reads the items as the shadcn CLI would: each one, what it needs, and no file of this repository.
import { readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { describe, expect, test } from 'vitest'
import { HOME, importsOf, packageOf, registry, TARGET } from './registry.mjs'

const url = 'http://registry.test/r'
const files = registry(url)
const items = new Map(
  [...files.values()].flatMap((item) => (item.name === 'dotwork' ? [] : [[item.name, item]])),
)
const nameOf = (address) => address.slice(url.length + 1, -'.json'.length)

/** An item and all that comes with it. */
function installed(name, seen = new Set()) {
  if (seen.has(name)) return seen
  seen.add(name)
  const item = items.get(name)
  expect(item, `no item ${name}`).toBeDefined()
  for (const address of item.registryDependencies) installed(nameOf(address), seen)
  return seen
}

/** What `spec` in `from` can point at. */
function targetsOf(from, spec) {
  const base = posix.join(posix.dirname(from), spec)
  return [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`]
}

describe('registry', () => {
  test('has an item for every folder of src that a page can import from', () => {
    const src = join(import.meta.dirname, '../src')
    const index = readFileSync(join(src, 'index.ts'), 'utf8')
    const exported = importsOf('index.ts', index).map((spec) => spec.split('/')[1])
    expect(exported.filter((name) => !items.has(name))).toEqual([])
    expect(files.get('registry.json').items.map(({ name }) => name)).toEqual([...items.keys()])
    expect(registry().get('button.json').registryDependencies).toContain(`${HOME}/r/wire.json`)
  })

  test.each([...items.keys()])('%s comes with all that it imports', (name) => {
    const tree = [...installed(name)].map((other) => items.get(other))
    const there = new Set(tree.flatMap((item) => item.files.map((file) => file.target)))
    const packages = new Set([
      'react',
      'react-dom',
      ...tree.flatMap((item) =>
        item.dependencies.map((used) => used.slice(0, used.lastIndexOf('@'))),
      ),
    ])
    const missing = items.get(name).files.flatMap(({ path, target, content }) =>
      importsOf(path, content)
        .filter((spec) =>
          spec.startsWith('.')
            ? !targetsOf(target, spec).some((found) => there.has(found))
            : !packages.has(packageOf(spec)),
        )
        .map((spec) => `${path} imports ${spec}`),
    )
    expect(missing).toEqual([])
  })

  test('brings the tokens along, also to what imports nothing from look', () => {
    for (const [name, item] of items)
      if (name !== 'engine' && name !== 'look')
        expect(item.registryDependencies, name).toContain(`${url}/look.json`)
  })

  test('marks a copied file for the client as the package build does', () => {
    const contentOf = (name, file) =>
      items.get(name).files.find(({ path }) => path === `src/${name}/${file}`).content
    expect(contentOf('button', 'button.tsx')).toMatch(/^'use client';\n/)
    expect(contentOf('button', 'index.ts')).not.toContain('use client')
    expect(contentOf('button', 'button.css')).not.toContain('use client')
    expect(contentOf('avatar', 'initials.ts')).not.toContain('use client')
  })

  test('keeps the tree of src, without tests and demos', () => {
    for (const item of items.values())
      for (const { path, target } of item.files) {
        expect(target).toBe(`${TARGET}/${path.slice('src/'.length)}`)
        expect(path).toMatch(new RegExp(`^src/${item.name}/`))
        expect(path).not.toMatch(/\.(test|demo)\./)
      }
  })
})
