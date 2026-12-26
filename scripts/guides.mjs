// Type-checks every `tsx` block of the guides and of the agent skill against the package, so that an
// example cannot use a prop that is not there.
import { execFileSync } from 'node:child_process'
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const pages = globSync(['docs/guides/*.md', 'skills/**/*.md'], { cwd: root }).sort()
const problems = []
const blocks = []

for (const page of pages) {
  const text = readFileSync(join(root, page), 'utf8')
  if (page.startsWith('docs/guides/')) {
    const head = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? ''
    for (const key of ['title', 'description', 'order'])
      if (!new RegExp(`^${key}: .+`, 'm').test(head)) problems.push(`${page}: no ${key}`)
  }
  for (const found of text.matchAll(/^```tsx\n([\s\S]*?)^```$/gm)) {
    blocks.push({
      page,
      line: text.slice(0, found.index).split('\n').length,
      code: found[1],
      file: `${blocks.length}.tsx`,
    })
  }
}

const temporary = mkdtempSync(join(root, '.guides-'))
try {
  for (const { file, code } of blocks) writeFileSync(join(temporary, file), `${code}export {}\n`)
  writeFileSync(
    join(temporary, 'tsconfig.json'),
    JSON.stringify({
      extends: '../tsconfig.json',
      compilerOptions: { paths: { '@0xrnp/dotzy': ['../src/index.ts'] } },
      include: ['*.tsx'],
    }),
  )
  execFileSync(join(root, 'node_modules/.bin/tsc'), ['-p', 'tsconfig.json', '--pretty', 'false'], {
    cwd: temporary,
    encoding: 'utf8',
  })
} catch (error) {
  // Say where in the guide, not where in the temporary file.
  const said = String(error.stdout || error.message).replace(
    /^(?:\S*\/)?(\d+)\.tsx\((\d+),\d+\)/gm,
    (_, block, line) => `${blocks[block].page}:${blocks[block].line + Number(line)}`,
  )
  problems.push(said.trim())
} finally {
  rmSync(temporary, { recursive: true, force: true })
}

if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`${blocks.length} examples of the guides type-check`)
