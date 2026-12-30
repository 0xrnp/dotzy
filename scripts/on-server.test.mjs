import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { ON_A_SERVER } from '../vite.config'

const src = join(import.meta.dirname, '../src')
const fileOf = (name) =>
  ['.ts', '.tsx', '/index.ts'].map((end) => join(src, name + end)).find(existsSync)

it('lets files for a server call only what is there on a server', () => {
  const wrong = ON_A_SERVER.flatMap((name) => {
    const text = readFileSync(fileOf(name), 'utf8')
    const imports = /^import \{([^}]*)\} from '(\.[^']+)'$/gm
    const code = text.replace(imports, '')
    return [...text.matchAll(imports)].flatMap(([, names, from]) => {
      const other = join(name, '..', from)
      if (ON_A_SERVER.includes(other)) return []
      // Components may come from there, because a server only passes them on.
      return names
        .split(',')
        .map((one) => one.trim().split(' as ').at(-1))
        .filter((one) => /^\w+$/.test(one) && new RegExp(`(?<![\\w.])${one}\\(`).test(code))
        .map((one) => `${name} calls ${one} of ${other}`)
    })
  })
  expect(wrong).toEqual([])
})
