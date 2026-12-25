// The package has one style sheet for each component, with what it shares with others written into
// each, so a shared rule can come again after the rule that changed it. Whatever the order, what
// wins in `styles.css` has to win by weight.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { expect, test } from 'vitest'
import { raised, ranksOf } from '../vite.config.ts'
import { importsOf } from './registry.mjs'

const src = resolve(import.meta.dirname, '../src')

const read = new Map()
/** The files of ours that `file` imports. Each is parsed once. */
function nextOf(file) {
  if (!read.has(file)) {
    const found = importsOf(file, readFileSync(file, 'utf8')).filter((spec) => spec.startsWith('.'))
    read.set(
      file,
      found.map((spec) => {
        const base = join(dirname(file), spec)
        return [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), base].find(existsSync)
      }),
    )
  }
  return read.get(file)
}

/** The style sheets that `entry` of `src` leads to, in their order. */
function sheetsOf(entry) {
  const seen = new Set()
  const sheets = []
  const visit = (file) => {
    if (seen.has(file)) return
    seen.add(file)
    if (file.endsWith('.css')) return sheets.push(file)
    for (const next of nextOf(file)) visit(next)
  }
  visit(join(src, entry))
  return sheets.filter((sheet) => dirname(sheet) !== join(src, 'look'))
}

/** Classes that one element can have at once, as far as the components write them. */
function together() {
  const sets = []
  for (const name of readdirSync(src, { recursive: true })) {
    if (!name.endsWith('.tsx') || /\.(test|demo)\./.test(name)) continue
    const text = readFileSync(join(src, name), 'utf8')
    // `<Button className="dw-x">` is a `.dw-button` too.
    for (const [, tag, written] of text.matchAll(
      /<([A-Z]\w*)\b[^<>]*?\bclassName=("[^"]*"|\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})/g,
    )) {
      const own = `dw-${tag.replace(/(?!^)([A-Z])/g, '-$1').toLowerCase()}`
      sets.push(new Set([own, ...(written.match(/dw-[\w-]*\w/g) ?? [])]))
    }
    for (const [written] of text.matchAll(/(["'`])(?:(?!\1)[^\n])*dw-(?:(?!\1)[^\n])*\1/g))
      sets.push(new Set(written.match(/dw-[\w-]*\w/g)))
  }
  return sets
}

/** Every style rule of a sheet. */
function rulesOf(text) {
  const rules = []
  const read = (body, around) => {
    let start = 0
    let depth = 0
    let head = ''
    let open = 0
    for (let i = 0; i < body.length; i++) {
      if (body[i] === '{' && depth++ === 0) {
        head = body.slice(start, i).split(';').at(-1).trim()
        open = i + 1
      } else if (body[i] === '}' && --depth === 0) {
        const inside = body.slice(open, i)
        if (/^@(layer|media|supports|container)/.test(head))
          read(inside, head.startsWith('@layer') ? around : `${around}${head} `)
        else if (!head.startsWith('@')) {
          const set = [...inside.matchAll(/(?:^|;)\s*([\w-]+)\s*:\s*([^;]+)/g)].map(
            ([, property, value]) => [property, value.trim()],
          )
          for (const selector of split(head)) rules.push({ selector, set, around })
        }
        start = i + 1
      }
    }
  }
  read(text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("[^"]*"\)/g, 'url()'), '')
  return rules
}

/** A list of selectors, apart at the commas that are not in brackets. */
function split(list) {
  const parts = ['']
  let depth = 0
  for (const letter of list) {
    if (letter === '(' || letter === '[') depth++
    if (letter === ')' || letter === ']') depth--
    if (letter === ',' && depth === 0) parts.push('')
    else parts[parts.length - 1] += letter
  }
  return parts.map((part) => part.trim().replace(/\s+/g, ' '))
}

function weight(selector) {
  let classes = 0
  let elements = 0
  let rest = selector.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, '')
  rest = rest.replace(/:(?:is|not|has)\(((?:[^()]|\([^()]*\))*)\)/g, (_, list) => {
    const [most] = split(list)
      .map(weight)
      .sort((a, b) => b - a)
    classes += Math.floor(most / 100)
    elements += most % 100
    return ''
  })
  rest = rest.replace(/::[\w-]+(\([^)]*\))?/g, () => {
    elements++
    return ''
  })
  rest = rest.replace(/\.[\w-]+|\[[^\]]*\]|:[\w-]+(\([^)]*\))?/g, () => {
    classes++
    return ''
  })
  return classes * 100 + elements + (rest.match(/(^|[\s>+~])[a-z][\w-]*/g)?.length ?? 0)
}

/** The classes of the element that a selector picks, and the pseudo-element. */
function subject(selector) {
  const last = selector.split(/[\s>+~]+(?![^([]*[)\]])/).at(-1)
  return {
    classes: last.replace(/\([^)]*\)/g, '').match(/(?<=\.)[\w-]+/g) ?? [],
    pseudo: /::[\w-]+/.exec(last)?.[0] ?? '',
  }
}

/** `padding` also sets `padding-left`. */
const overlap = (a, b) => a === b || a.startsWith(`${b}-`) || b.startsWith(`${a}-`)

test('a rule that wins in styles.css wins in every order of the files of components', () => {
  const order = sheetsOf('index.ts')
  const files = readdirSync(src)
    .filter((name) => existsSync(join(src, name, 'index.ts')))
    .map((name) => sheetsOf(`${name}/index.ts`))
  const ranks = ranksOf(order, files)
  const rulesBySheet = new Map(
    order.map((sheet) => {
      const text = readFileSync(sheet, 'utf8')
      const after = rulesOf(raised(text, ranks.get(sheet)))
      const rules = rulesOf(text).map((rule, at) => ({
        ...rule,
        ...subject(rule.selector),
        weight: weight(rule.selector),
        heavier: weight(after[at].selector),
      }))
      return [sheet, rules]
    }),
  )
  const sets = together()
  const mayMeet = (a, b) =>
    a.some((one) => b.includes(one)) ||
    sets.some((set) => a.some((one) => set.has(one)) && b.some((one) => set.has(one)))

  const left = new Set()
  const done = new Set()
  for (const file of files)
    for (const one of file)
      for (const other of file) {
        const [first, later] = [one, other].sort((a, b) => order.indexOf(a) - order.indexOf(b))
        if (first === later || done.has(`${first} ${later}`)) continue
        done.add(`${first} ${later}`)
        for (const a of rulesBySheet.get(first))
          for (const b of rulesBySheet.get(later)) {
            const wins = b.weight >= a.weight
            const margin = b.heavier - a.heavier
            // The quick questions first: hardly a pair gets as far as the last one.
            if (a.pseudo !== b.pseudo || (wins ? margin > 0 : margin < 0)) continue
            const differ = b.set.some(([property, value]) =>
              a.set.some(([name, was]) => overlap(property, name) && was !== value),
            )
            if (differ && mayMeet(a.classes, b.classes))
              left.add(`${later.slice(src.length)} ${b.selector} / ${a.selector}`)
          }
      }
  expect(Math.max(...ranks.values())).toBeLessThan(40)
  expect([...left]).toEqual([])
})
