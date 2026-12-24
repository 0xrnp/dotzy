import { type ComponentPropsWithoutRef, type ReactNode, useState } from 'react'
import { useLive } from '../article/use-live'
import { plainLink, type RenderLink } from '../link/link'
import { countTags, TagFilter } from './tag-filter'
import './project.css'

export interface Project {
  /** Also its identity, so no two may share one. */
  title: string
  summary: ReactNode
  href?: string | undefined
  /** Address of the source code. */
  repo?: string | undefined
  tags?: readonly string[] | undefined
  year?: string | number | undefined
  /** In a word or two, such as "in use" or "retired". */
  status?: ReactNode
  image?: { src: string; alt: string; width?: number; height?: number } | undefined
  facts?: readonly { label: string; value: ReactNode }[] | undefined
  /** What more there is to say. Shown when a row is opened, and under the first summary. */
  details?: ReactNode
}

export interface ProjectListProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className'> {
  className?: string | undefined
  /** The first one gets the most room. */
  projects: readonly Project[]
  /** Something that works, for the first project, across the whole width. Instead of its image. */
  live?: ReactNode
  /** The tag shown. `null` is everything. */
  tag?: string | null | undefined
  defaultTag?: string | null | undefined
  onTagChange?: ((tag: string | null) => void) | undefined
  renderLink?: RenderLink | undefined
  headingLevel?: 2 | 3 | 4 | undefined
  tagsLabel?: string | undefined
  allLabel?: string | undefined
  visitLabel?: string | undefined
  repoLabel?: string | undefined
  emptyText?: ReactNode
  /** Read out when the filter changes. */
  countText?: ((count: number) => string) | undefined
}

const hasMore = ({ details, facts, href, repo, image }: Project) =>
  Boolean(details || facts?.length || href || repo || image)

export function ProjectList({
  className,
  projects,
  live,
  tag,
  defaultTag = null,
  onTagChange,
  renderLink = plainLink,
  headingLevel = 3,
  tagsLabel = 'Show projects about',
  allLabel = 'All',
  visitLabel = 'Visit',
  repoLabel = 'Source',
  emptyText = 'No projects yet',
  countText = (count) => (count === 1 ? '1 project' : `${count} projects`),
  ...rest
}: ProjectListProps) {
  const scripted = useLive()
  const [own, setOwn] = useState(defaultTag)
  const chosen = tag === undefined ? own : tag
  const tags = countTags(projects)
  const shown = chosen ? projects.filter((project) => project.tags?.includes(chosen)) : projects
  const first = shown[0] === projects[0] ? shown[0] : undefined
  const others = first ? shown.slice(1) : shown
  const Heading = `h${headingLevel}` as const

  const links = ({ title, href, repo }: Project) => {
    const link = (to: string, label: string) =>
      renderLink({
        href: to,
        className: 'dw-project-link',
        children: (
          <>
            {label}
            <span className="dw-hidden"> {title}</span>
          </>
        ),
      })
    return href || repo ? (
      <p className="dw-project-links">
        {href ? link(href, visitLabel) : null}
        {repo ? link(repo, repoLabel) : null}
      </p>
    ) : null
  }
  const facts = ({ facts = [] }: Project) =>
    facts.length > 0 ? (
      <dl className="dw-project-facts">
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    ) : null
  const picture = ({ image }: Project) => {
    if (!image) return null
    const { alt, ...more } = image
    return <img className="dw-project-image" loading="lazy" alt={alt} {...more} />
  }
  const when = ({ year, status }: Project) =>
    year || status ? (
      <span className="dw-project-when">
        {status ? <span>{status}</span> : null}
        {year ? <span className="dw-project-year">{year}</span> : null}
      </span>
    ) : null

  const row = (project: Project) => (
    <>
      <Heading className="dw-project-title">{project.title}</Heading>
      <span className="dw-project-summary">{project.summary}</span>
      {when(project)}
    </>
  )

  return (
    <div {...rest} className={className ? `dw-projects ${className}` : 'dw-projects'}>
      {scripted && tags.length > 1 ? (
        <TagFilter
          tags={tags}
          value={chosen}
          onValueChange={(next) => {
            setOwn(next)
            onTagChange?.(next)
          }}
          label={tagsLabel}
          allLabel={allLabel}
        />
      ) : null}
      <span role="status" className="dw-hidden">
        {chosen ? countText(shown.length) : null}
      </span>
      {projects.length === 0 ? <p className="dw-project-empty">{emptyText}</p> : null}

      {first ? (
        <section className="dw-project-first">
          <div className="dw-project-about">
            <div>
              <Heading className="dw-project-title">{first.title}</Heading>
              {when(first)}
            </div>
            <div>
              <p className="dw-project-summary">{first.summary}</p>
              {first.details ? <div className="dw-project-details">{first.details}</div> : null}
              {facts(first)}
              {links(first)}
            </div>
          </div>
          {live || first.image ? (
            <div className="dw-project-live">{live ?? picture(first)}</div>
          ) : null}
        </section>
      ) : null}

      {others.length > 0 ? (
        <ul className="dw-project-rows">
          {others.map((project) => (
            <li key={project.title}>
              {hasMore(project) ? (
                <details className="dw-project-row">
                  <summary>
                    {row(project)}
                    <span className="dw-project-mark" aria-hidden="true" />
                  </summary>
                  <div className="dw-project-more">
                    <div>
                      {project.details ? (
                        <div className="dw-project-details">{project.details}</div>
                      ) : null}
                      {facts(project)}
                      {links(project)}
                    </div>
                    {picture(project)}
                  </div>
                </details>
              ) : (
                <div className="dw-project-row">{row(project)}</div>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
