// The docs of a component as Markdown, for the package and for the website.
import { groupOf } from '../site/groups.ts'
import { WORDS } from './api.mjs'

const cell = (text) => text.replaceAll('|', '\\|').replace(/\s*\n\s*/g, ' ')
const code = (text) => (text ? `\`${cell(text).replaceAll('`', "'")}\`` : '')
const fence = (text, language = 'tsx') => `\`\`\`${language}\n${text.trim()}\n\`\`\`\n`

function propsOf({ name, about, props, element }) {
  const words = props.filter((prop) => prop.about === WORDS && prop.default)
  const others = props.filter((prop) => !words.includes(prop))
  const parts = [`## ${name}\n`]
  if (about) parts.push(`${about}\n`)
  if (others.length > 0)
    parts.push(
      [
        '| Prop | Type | Default | |',
        '| --- | --- | --- | --- |',
        ...others.map(
          (prop) =>
            `| \`${prop.name}\`${prop.required ? ' (required)' : ''} | ${code(prop.type)} | ${code(prop.default)} | ${cell(prop.about)} |`,
        ),
        '',
      ].join('\n'),
    )
  if (words.length > 0)
    parts.push(
      `Its words, for another language: ${words.map((prop) => `\`${prop.name}\` (${code(prop.default)})`).join(', ')}.\n`,
    )
  if (element)
    parts.push(`${props.length > 0 ? 'Every other' : 'Every'} prop goes to its \`${element}\`.\n`)
  return parts.join('\n')
}

/** The page of one component, in Markdown. */
export function pageOf({ demo, components, functions, types }) {
  const extra = types.filter(
    ({ name }) => !components.some((component) => name === `${component.name}Props`),
  )
  return [
    `# ${demo.title}\n`,
    `${demo.note}\n`,
    fence(demo.code),
    ...components.map(propsOf),
    ...functions.map(({ name, about, type }) =>
      [`## ${name}\n`, about && `${about}\n`, fence(`${name}: ${type}`, 'ts')]
        .filter(Boolean)
        .join('\n'),
    ),
    extra.length > 0 &&
      `## Types\n\n${fence(extra.map(({ about, text }) => (about ? `/** ${about} */\n${text}` : text)).join('\n\n'), 'ts')}`,
    `## Example\n\n${fence(demo.example)}`,
  ]
    .filter(Boolean)
    .join('\n')
}

/** `llms.txt`: how to start, then every guide and component. Each says where it is in `link`. */
export function llmsOf(start, guides, pages) {
  const groups = Map.groupBy(pages, ({ demo }) => groupOf(demo.order))
  return [
    start.trim(),
    '',
    '# Guides',
    '',
    ...guides.map(({ title, note, link }) => `- [${title}](${link}): ${note}`),
    '',
    '# Components',
    '',
    'Each has a page with its props, types and a whole example.',
    ...[...groups].flatMap(([group, found]) => [
      '',
      `## ${group}`,
      '',
      ...found.map(({ demo, link }) => `- [${demo.title}](${link}): ${demo.note}`),
    ]),
    '',
  ].join('\n')
}
