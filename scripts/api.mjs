// Reads what a page can use from the types themselves, so the docs cannot say something else.
import { basename, dirname, join, relative, resolve } from 'node:path'
import { SyntaxKind } from 'typescript/ast'
import { API, SignatureKind, SymbolFlags } from 'typescript/sync'

const root = resolve(import.meta.dirname, '..')

export const WORDS = 'Words that are shown or read out.'

/** Props that mean the same everywhere. A comment in the code wins. */
const USUAL = {
  className: 'Classes of your own, added to those of the component.',
  style: 'Styles of your own.',
  children: 'What is inside.',
  label: 'Its name. Always there for screen readers, also where it is not shown.',
  title: 'The title.',
  description: 'A line of explanation, read out with the name.',
  error: 'What is wrong. Shown under it and read out.',
  disabled: 'Cannot be used now.',
  required: 'Has to be filled in.',
  placeholder: 'An example, shown while it is empty.',
  value: 'What is chosen or filled in, when the page keeps it.',
  open: 'Open or not, when the page keeps it.',
  signal: 'The state, such as `busy` or `failed`.',
  color: 'Colour of what works: a name from the theme or any CSS colour.',
  headingLevel: 'Level of its headings, to fit the page around it.',
  renderLink: "Draws a link with your router's own link.",
  side: 'The side it opens on, if there is room.',
  align: 'How it lines up with what opens it.',
  items: 'What is in it, in order.',
  options: 'What there is to choose from.',
  loading: 'Shows that it is on its way.',
  locale: 'Language of numbers and dates. That of the page when left out.',
  empty: 'What stands there when there is nothing.',
  labels: WORDS,
  onRetry: 'Called by the button beside an error.',
}

const usual = (name) => {
  if (USUAL[name]) return USUAL[name]
  if (/(Label|Labels|Text|Title|Message|messages)$/.test(name)) return WORDS
  const start = /^default([A-Z]\w*)$/.exec(name)?.[1]
  if (start) return `Where \`${lower(start)}\` starts, when the component keeps it.`
  const change = /^on([A-Z]\w*)Change$/.exec(name)?.[1]
  if (change) return `Called with the new \`${lower(change)}\`.`
  return ''
}
const lower = (name) => name[0].toLowerCase() + name.slice(1)

/**
 * Every folder of `src` that a page can import from, with its components, functions and types.
 */
export function readApi() {
  const api = new API({ cwd: root })
  try {
    return read(
      api.createSnapshot({ openProjects: [join(root, 'tsconfig.json')] }).getProjects()[0],
    )
  } finally {
    api.close()
  }
}

/** Everything of ours comes from the package, in one import. */
function asPage(text, end) {
  const ours = []
  const rest = text
    .replace(/^import (type )?\{([^}]*)\} from '(\.[^']*)'\n/gm, (_, type, names, from) => {
      if (!from.includes('/site/'))
        ours.push(
          ...names
            .split(',')
            .map((name) => name.trim())
            .filter(Boolean)
            .map((name) => (type ? `type ${name}` : name)),
        )
      return ''
    })
    .trim()
  const bare = (name) => name.replace('type ', '')
  // The demos draw their pictures themselves, so that none is loaded from anywhere.
  const draws = ours.includes('scene') ? "const scene = (_: object) => '/your-picture.jpg'\n\n" : ''
  const names = [...new Set(ours)]
    .filter((name) => name !== 'scene')
    .sort((a, b) => bare(a).localeCompare(bare(b)))
  const line = names.length > 0 ? `import { ${names.join(', ')} } from '@0xrnp/dotzy'\n` : ''
  const others = /^(import [^\n]*\n)*/.exec(`${rest}\n`)[0]
  const body = `${draws}${rest.slice(others.length)}\n\n${end}`.trim()
  return {
    example: `${line}${others}\n${body}\n`,
    uses: names.map((name) => bare(name).split(' as ')[0]),
  }
}

function read(project) {
  const { checker, program } = project
  const said = (symbol) => {
    const comment = checker.getDocumentationCommentOfSymbol(symbol)
    return (typeof comment === 'string' ? comment : comment.map(({ text }) => text).join('')).trim()
  }
  const isOurs = (symbol) =>
    symbol.declarations.some(({ path }) => !path.includes('node_modules') && path.includes('/src/'))
  const textOf = (node) => {
    const { text } = node.getSourceFile()
    return text.slice(node.getStart(), node.end)
  }

  const members = (type, defaults = {}) =>
    checker
      .getPropertiesOfType(type)
      .filter(isOurs)
      .map((symbol) => {
        const optional = Boolean(symbol.flags & SymbolFlags.Optional)
        const written = symbol.valueDeclaration?.resolve(project)?.type
        const full = written
          ? textOf(written)
          : checker.typeToString(checker.getTypeOfSymbol(symbol))
        return {
          name: symbol.name,
          type: (optional ? full.replace(/\s*\|\s*undefined$/, '') : full).replace(/\s+/g, ' '),
          required: !optional,
          default: defaults[symbol.name],
          about: said(symbol) || usual(symbol.name),
        }
      })

  const index = checker.getSymbolOfSourceFile(join(root, 'src/index.ts'))
  const exported = new Set(checker.getExportsOfModule(index).map(({ name }) => name))

  /** The value and not the name of a constant that a page cannot see. A long one is left out. */
  const startOf = (node) => {
    if (node.kind !== SyntaxKind.Identifier || exported.has(node.text)) return textOf(node)
    let symbol = checker.getSymbolAtLocation(node)
    if (symbol && symbol.flags & SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol)
    const value = symbol?.valueDeclaration?.resolve(project)
    if (value?.kind === SyntaxKind.FunctionDeclaration) return undefined
    // Another prop, such as `busyLabel = children`.
    if (value?.kind !== SyntaxKind.VariableDeclaration) return textOf(node)
    const text =
      value.initializer && textOf(value.initializer).replace(/ (as const|satisfies .*)$/, '')
    return text && text.length <= 60 && !text.includes('\n') ? text : undefined
  }

  /** `{ size = 'medium' }` in the first parameter. */
  const defaultsOf = (symbol) => {
    const elements =
      symbol.valueDeclaration?.resolve(project)?.parameters?.[0]?.name?.elements ?? []
    return Object.fromEntries(
      elements
        .filter(({ initializer }) => initializer)
        .map(({ name, propertyName, initializer }) => [
          (propertyName ?? name).text,
          startOf(initializer),
        ]),
    )
  }

  /** What takes the props that are not listed, such as `<div>`, or the type of its events. */
  const elementOf = (props, declared) => {
    const event = props.find(({ name }) => name === 'onAuxClick')
    // Without `...rest` the types would promise what the code does not do.
    const takes = declared.parameters?.[0]?.name
    const passes = !takes?.elements || takes.elements.some(({ dotDotDotToken }) => dotDotDotToken)
    if (!event || !passes) return undefined
    // `interface CardProps extends Omit<ComponentPropsWithoutRef<'section'>, 'title'>`
    const given = declared.parameters?.[0]?.type
    const tag =
      given &&
      new RegExp(
        `(?:interface|type) ${textOf(given).replace(/\\W.*/s, '')}\\b[^{]*?ComponentProps\\w*<'(\\w+)'>`,
      ).exec(declared.getSourceFile().text)?.[1]
    if (tag) return `<${tag}>`
    const type = checker.typeToString(checker.getTypeOfSymbol(event))
    return /<((?:HTML|SVG)\w*Element)/.exec(type)?.[1]
  }

  const demoOf = (folder) => {
    const file = program.getSourceFile(join(root, 'src', folder, `${folder}.demo.tsx`))
    const chosen = file?.statements.find(({ kind }) => kind === SyntaxKind.ExportAssignment)
    const fields = chosen?.expression.expression?.properties ?? []
    const field = (name) => fields.find((property) => property.name?.text === name)?.initializer
    if (!file) return undefined
    const shown = field('Demo')
    return {
      title: field('title').text,
      order: Number(field('order').text),
      note: field('note').text,
      code: field('code').text,
      /** The whole demo as a page would write it, and what that takes from the package. */
      ...asPage(
        file.text.slice(0, chosen.getStart()),
        shown.kind === SyntaxKind.Identifier
          ? ''
          : `export const Example = ${textOf(shown).replaceAll('\n  ', '\n')}\n`,
      ),
    }
  }

  const folders = new Map()
  for (const entry of checker.getExportsOfModule(index)) {
    const symbol = entry.flags & SymbolFlags.Alias ? checker.getAliasedSymbol(entry) : entry
    const declared = symbol.declarations[0].resolve(project)
    const folder = basename(dirname(relative(root, declared.getSourceFile().fileName)))
    if (!folders.has(folder)) {
      folders.set(folder, {
        folder,
        demo: demoOf(folder),
        components: [],
        functions: [],
        types: [],
      })
    }
    const { components, functions, types } = folders.get(folder)
    const about = said(symbol)

    if (!(symbol.flags & SymbolFlags.Value)) {
      types.push({ name: entry.name, about, text: textOf(declared).replace(/^export /, '') })
      continue
    }
    const type = checker.getTypeOfSymbol(symbol)
    const [signature] = checker.getSignaturesOfType(type, SignatureKind.Call)
    if (!signature || !/^[A-Z]/.test(entry.name)) {
      functions.push({ name: entry.name, about, type: checker.typeToString(type) })
      continue
    }
    const props =
      signature.parameters.length > 0 ? checker.getParameterType(signature, 0) : undefined
    const all = props ? checker.getPropertiesOfType(props) : []
    components.push({
      name: entry.name,
      about,
      props: props ? members(props, defaultsOf(symbol)) : [],
      element: elementOf(all, declared),
    })
  }
  return [...folders.values()].sort((a, b) => (a.demo?.order ?? 1e6) - (b.demo?.order ?? 1e6))
}
