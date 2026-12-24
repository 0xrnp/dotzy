// Runs after `tsc` in `pnpm build`. Node's own way of finding modules needs whole file names in the
// type files too, and style sheets have no types.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const dist = resolve(import.meta.dirname, '../dist')
for (const name of readdirSync(dist, { recursive: true })) {
  if (!name.endsWith('.d.ts')) continue
  const file = join(dist, name)
  const whole = (path) => {
    if (path.endsWith('.js')) return path
    const target = resolve(dirname(file), path)
    if (existsSync(`${target}.d.ts`)) return `${path}.js`
    if (existsSync(join(target, 'index.d.ts'))) return `${path.replace(/\/$/, '')}/index.js`
    throw new Error(`${name} imports ${path}, which has no types`)
  }
  const text = readFileSync(file, 'utf8')
    .replace(/^import '[^']+\.css';?\n/gm, '')
    .replace(/(from |import\()(['"])(\.[^'"]*)\2/g, (_, before, quote, path) => {
      return `${before}${quote}${whole(path)}${quote}`
    })
  writeFileSync(file, text)
}
