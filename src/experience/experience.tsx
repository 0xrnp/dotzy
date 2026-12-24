import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from 'react'
import { useLive } from '../article/use-live'
import { describeMonths, monthOf, readMonth, type Span, shared } from './months'
import './experience.css'

export interface Role {
  title: string
  /** Who it was for. */
  org: string
  orgHref?: string | undefined
  /** `2024-03`, or `2024` when the month does not matter. */
  start: string
  /** Leave it out while it goes on. */
  end?: string | undefined
  place?: string | undefined
  summary?: ReactNode
  /** What was done. */
  did?: readonly string[] | undefined
  /** What came of it. */
  outcome?: ReactNode
}

export interface ExperienceProps
  extends Omit<ComponentPropsWithoutRef<'ol'>, 'children' | 'className'> {
  className?: string | undefined
  /** In the order you want them, usually the newest first. */
  roles: readonly Role[]
  /** The month that current roles are counted up to. This month when left out. */
  now?: Date | undefined
  headingLevel?: 2 | 3 | 4 | undefined
  presentLabel?: string | undefined
  /** Read before the outcome. */
  outcomeLabel?: string | undefined
  formatMonth?: ((date: string) => string) | undefined
  durationText?: ((months: number) => string) | undefined
  /** Said for a role that began while another was going on. */
  overlapText?: ((other: Role, duration: string) => string) | undefined
  emptyText?: ReactNode
}

/** Written the same way everywhere, so that server and browser agree. */
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
function defaultMonth(date: string) {
  const month = readMonth(date)
  if (month === null || /^\d{4}$/.test(date)) return date
  return MONTH.format(Date.UTC(Math.floor(month / 12), month % 12))
}

export function Experience({
  className,
  roles,
  now,
  headingLevel = 3,
  presentLabel = 'now',
  outcomeLabel = 'What came of it:',
  formatMonth = defaultMonth,
  durationText = describeMonths,
  overlapText = (other, duration) => `Alongside ${other.title}, ${other.org}, for ${duration}.`,
  emptyText = 'No roles yet',
  ...rest
}: ExperienceProps) {
  const live = useLive()
  // A page may be made months before it is read, so the server leaves out what depends on today.
  const today = now ? monthOf(now) : live ? monthOf(new Date()) : null
  const known = roles
    .flatMap(({ start, end }) => [readMonth(start), end ? readMonth(end) : null])
    .filter((month) => month !== null)
  const last = Math.max(today ?? 0, ...known)
  const first = Math.min(last, ...known)
  const whole = Math.max(1, last - first)

  const spanOf = ({ start, end }: Role): Span | null => {
    const from = readMonth(start)
    const to = end ? readMonth(end) : last
    return from === null || to === null ? null : { from, to: Math.max(from, to) }
  }
  const spans = roles.map((role) => ({ role, span: spanOf(role) }))

  if (roles.length === 0) return <p className="ww-experience-empty">{emptyText}</p>
  const Heading = `h${headingLevel}` as const
  return (
    <ol {...rest} className={className ? `ww-experience ${className}` : 'ww-experience'}>
      {spans.map(({ role, span }) => {
        const counted = span && (role.end || today !== null)
        const others = spans.flatMap((other) => {
          if (!span || !other.span || other.role === role) return []
          const months = shared(span, other.span)
          // Said once, by the one that came second.
          const second =
            span.from > other.span.from ||
            (span.from === other.span.from && roles.indexOf(role) < roles.indexOf(other.role))
          if (months === 0 || !second) return []
          // How long is not known on a server while both still go on.
          return role.end || other.role.end || today !== null ? [{ role: other.role, months }] : []
        })
        return (
          <li key={`${role.org} ${role.title} ${role.start}`} className="ww-role">
            <div className="ww-role-when">
              <span className="ww-role-dates">
                <time dateTime={role.start}>{formatMonth(role.start)}</time>
                {' to '}
                {role.end ? (
                  <time dateTime={role.end}>{formatMonth(role.end)}</time>
                ) : (
                  <span>{presentLabel}</span>
                )}
              </span>
              {counted ? (
                <span className="ww-role-length">{durationText(span.to - span.from)}</span>
              ) : null}
              {/* The same scale in every row, so that roles at the same time are one above the other. */}
              {span ? (
                <span className="ww-role-track" aria-hidden="true">
                  <span
                    className="ww-fill"
                    style={
                      {
                        '--ww-from': (span.from - first) / whole,
                        '--ww-share': (span.to - span.from) / whole,
                      } as CSSProperties
                    }
                  />
                </span>
              ) : null}
            </div>
            <div className="ww-role-text">
              <Heading className="ww-role-title">{role.title}</Heading>
              <p className="ww-role-org">
                {role.orgHref ? <a href={role.orgHref}>{role.org}</a> : role.org}
                {role.place ? <span>{role.place}</span> : null}
              </p>
              {others.map(({ role: other, months }) => (
                <p key={`${other.org} ${other.title}`} className="ww-role-overlap">
                  {overlapText(other, durationText(months))}
                </p>
              ))}
              {role.summary ? <p className="ww-role-summary">{role.summary}</p> : null}
              {role.did?.length ? (
                <ul className="ww-role-did">
                  {role.did.map((one) => (
                    <li key={one}>{one}</li>
                  ))}
                </ul>
              ) : null}
              {role.outcome ? (
                <p className="ww-role-outcome">
                  <span className="ww-hidden">{outcomeLabel} </span>
                  {role.outcome}
                </p>
              ) : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
