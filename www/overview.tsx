import { pages } from 'virtual:dotwork/pages'
import { Heading, List } from '../src'
import { written } from './component-page'
import { byGroup, renderLink } from './router'

const guides = pages.filter(({ kind }) => kind === 'guide')
export const groups = byGroup.filter(({ group }) => group !== 'Guides')
const count = groups.reduce((sum, { found }) => sum + found.length, 0)
export const idOf = (group: string) => group.toLowerCase().replaceAll(' ', '-')

const rows = (of: typeof pages) =>
  of.map(({ href, title, note }) => ({ id: href, href, title, description: written(note) }))

export function ComponentsPage() {
  return (
    <div className="www-page">
      <h1 tabIndex={-1}>Components</h1>
      <p className="www-note">
        {count} pages, by what they are for. Each has a live example, its code and every prop.
      </p>
      {groups.map(({ group, found }) => (
        <section key={group}>
          <Heading id={idOf(group)}>{group}</Heading>
          <List className="www-list" items={rows(found)} renderLink={renderLink} />
        </section>
      ))}
    </div>
  )
}

export function GuidesPage() {
  return (
    <div className="www-page">
      <h1 tabIndex={-1}>Guides</h1>
      <p className="www-note">Start here, then pick what you are building.</p>
      <List className="www-list" items={rows(guides)} renderLink={renderLink} />
    </div>
  )
}
