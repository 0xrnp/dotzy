import { type ComponentInfo, type PropInfo, pages } from 'virtual:dotzy/pages'
import type { ComponentType, ReactNode } from 'react'
import {
  Accordion,
  Button,
  CodeBlock,
  CodeTabs,
  Heading,
  PostNav,
  Table,
  type TableColumn,
} from '../src'
import { ReleaseNote } from './release-note'
import { Link, renderLink } from './router'

/** The comments in the code are written in Markdown, of which only `code` is used. */
export const written = (text: string): ReactNode =>
  [...text.matchAll(/`([^`]*)`|[^`]+/g)].map(({ 0: all, 1: code, index }) =>
    code === undefined ? all : <code key={index}>{code}</code>,
  )

const columns: TableColumn<PropInfo>[] = [
  {
    key: 'name',
    header: 'Prop',
    cell: ({ name, required }) => (
      <>
        <code>{name}</code>
        {required ? <span className="www-required">required</span> : null}
      </>
    ),
  },
  { key: 'about', header: 'What it does', cell: ({ about }) => written(about) },
  { key: 'type', header: 'Type', cell: ({ type }) => <code>{type}</code> },
  {
    key: 'default',
    header: 'Default',
    cell: ({ default: start }) => (start === undefined ? null : <code>{start}</code>),
  },
]

/** `Props` of one component. Its texts are listed apart, because they all mean the same. */
function Props({ name, about, props, element }: ComponentInfo['components'][number]) {
  const texts = props.filter((prop) => prop.about.startsWith('Words that') && prop.default)
  const others = props.filter((prop) => !texts.includes(prop))
  return (
    <section>
      <Heading id={name.toLowerCase()}>{name}</Heading>
      {about ? <p>{written(about)}</p> : null}
      {others.length > 0 ? (
        <Table
          className="www-props"
          caption={`Props of ${name}`}
          columns={columns}
          rows={others}
          rowKey={(prop) => prop.name}
        />
      ) : null}
      {texts.length > 0 ? (
        <p className="www-texts">
          Its words, for another language:{' '}
          {texts.map((prop, i) => (
            <span key={prop.name}>
              {i > 0 ? ', ' : null}
              <code>{prop.name}</code> ({prop.default})
            </span>
          ))}
          .
        </p>
      ) : null}
      {element ? (
        <p>
          {props.length > 0 ? 'Every other' : 'Every'} prop goes to its <code>{element}</code>.
        </p>
      ) : null}
    </section>
  )
}

/** Hands over the promise, because a browser may refuse to copy after waiting for the text. */
async function copyPage(path: string) {
  const text = fetch(`${path}.md`).then((answer) => {
    if (!answer.ok) throw new Error(`${path}.md: ${answer.status}`)
    return answer.text()
  })
  if (!('ClipboardItem' in window)) return navigator.clipboard.writeText(await text)
  const blob = text.then((words) => new Blob([words], { type: 'text/plain' }))
  return navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
}

export function PageTools({ path, children }: { path: string; children?: ReactNode }) {
  return (
    <div className="www-tools">
      <Button
        variant="quiet"
        size="small"
        run={() => copyPage(path)}
        doneLabel="Copied"
        failedLabel="Not copied"
        onRunError={() => {}}
      >
        Copy page as Markdown
      </Button>
      <a href={`${path}.md`}>Open it</a>
      {children}
    </div>
  )
}

/** The version that it came with, and a way to what else did. */
function Since({ path }: { path: string }) {
  const since = pages.find(({ href }) => href === path)?.since
  if (!since) return null
  return (
    <Link href={`/guides/whats-new#${since.replaceAll('.', '-')}`} className="www-since">
      Since {since}
    </Link>
  )
}

/** The pages before and after, and some of the same group. */
export function Neighbours({ path }: { path: string }) {
  const at = pages.findIndex(({ href }) => href === path)
  const own = pages.filter(({ group }) => group === pages[at]?.group)
  const place = own.findIndex(({ href }) => href === path)
  const isComponent = pages[at]?.kind === 'component'
  return (
    <PostNav
      className="www-more"
      label="More pages"
      previous={pages[at - 1]}
      next={pages[at + 1]}
      // The ones that follow it, and round to the start of the group.
      related={isComponent ? [...own.slice(place + 1), ...own.slice(0, place)].slice(0, 6) : []}
      relatedLabel={`More in ${pages[at]?.group}`}
      renderLink={renderLink}
    />
  )
}

/** The package brings everything. The other way copies the files of this one and what it needs. */
function Install({ folder, components, functions }: ComponentInfo) {
  const names = [...components, ...functions].map(({ name }) => name).join(', ')
  return (
    <>
      <CodeTabs
        group="install"
        label="Ways to add it"
        items={[
          { label: 'Package', code: `import { ${names} } from '@0xrnp/dotzy'`, lang: 'tsx' },
          {
            label: 'Copy the source',
            code: `npx shadcn@latest add https://dotzy.0xrnp.in/r/${folder}.json`,
            lang: 'sh',
          },
        ]}
      />
      <ReleaseNote />
    </>
  )
}

export function ComponentPage({
  path,
  info,
  Demo,
}: {
  path: string
  info: ComponentInfo
  Demo: ComponentType
}) {
  const { title, note, code, example, components, functions, types } = info
  return (
    <article className="www-page">
      <h1>{title}</h1>
      <p className="www-note">{written(note)}</p>
      <PageTools path={path}>
        <Since path={path} />
      </PageTools>
      <div className="www-demo">
        <Demo />
      </div>
      <CodeBlock code={code} language="tsx" />
      <Accordion
        headingLevel={2}
        items={[
          {
            value: 'example',
            title: 'The whole example',
            content: <CodeBlock code={example} language="tsx" />,
          },
          { value: 'install', title: 'Add it to your page', content: <Install {...info} /> },
        ]}
      />
      {components.map((component) => (
        <Props key={component.name} {...component} />
      ))}
      {functions.map(({ name, about, type }) => (
        <section key={name}>
          <Heading id={name.toLowerCase()}>{name}</Heading>
          {about ? <p>{written(about)}</p> : null}
          <CodeBlock code={`${name}: ${type}`} language="ts" />
        </section>
      ))}
      {types.length > 0 ? (
        <section>
          <Heading id="types">Types</Heading>
          <CodeBlock
            language="ts"
            code={types
              .map(({ about, text }) => (about ? `/** ${about} */\n${text}` : text))
              .join('\n\n')}
          />
        </section>
      ) : null}
      <Neighbours path={path} />
    </article>
  )
}
