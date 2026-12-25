import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from 'react'
import { useDotwork } from '../look/provider'
import { useLive } from '../look/use-live'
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
  /** Writes a month in another way. */
  formatMonth?: ((date: string) => string) | undefined
  durationText?: ((months: number) => string) | undefined
  /** Said for a role that began while another was going on. */
  overlapText?: ((other: Role, duration: string) => string) | undefined
  emptyText?: ReactNode
}

/** In the language of the page and not of the visitor, because the text is in it as well. */
function monthIn(locale: string): (date: string) => string {
  const format = new Intl.DateTimeFormat(locale, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
  return (date) => {
    const month = readMonth(date)
    if (month === null || /^\d{4}$/.test(date)) return date
    return format.format(Date.UTC(Math.floor(month / 12), month % 12))
  }
}

export function Experience({
  className,
  roles,
  now,
  headingLevel = 3,
  presentLabel = 'now',
  outcomeLabel = 'What came of it:',
  formatMonth,
  durationText = describeMonths,
  overlapText = (other, duration) => `Alongside ${other.title}, ${other.org}, for ${duration}.`,
  emptyText = 'No roles yet',
  ...rest
}: ExperienceProps) {
  const live = useLive()
  const { locale = 'en-GB' } = useDotwork()
  const write = formatMonth ?? monthIn(locale)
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

  if (roles.length === 0) return <p className="dw-experience-empty">{emptyText}</p>
  const Heading = `h${headingLevel}` as const
  return (
    <ol {...rest} className={className ? `dw-experience ${className}` : 'dw-experience'}>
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
          <li key={`${role.org} ${role.title} ${role.start}`} className="dw-role">
            <div className="dw-role-when">
              <span className="dw-role-dates">
                <time dateTime={role.start} suppressHydrationWarning>
                  {write(role.start)}
                </time>
                {' to '}
                {role.end ? (
                  <time dateTime={role.end} suppressHydrationWarning>
                    {write(role.end)}
                  </time>
                ) : (
                  <span>{presentLabel}</span>
                )}
              </span>
              {counted ? (
                <span className="dw-role-length">{durationText(span.to - span.from)}</span>
              ) : null}
              {/* The same scale in every row, so that roles at the same time are one above the other. */}
              {span ? (
                <span className="dw-role-track" aria-hidden="true">
                  <span
                    className="dw-fill"
                    style={
                      {
                        '--dw-from': (span.from - first) / whole,
                        '--dw-share': (span.to - span.from) / whole,
                      } as CSSProperties
                    }
                  />
                </span>
              ) : null}
            </div>
            <div className="dw-role-text">
              <Heading className="dw-role-title">{role.title}</Heading>
              <p className="dw-role-org">
                {role.orgHref ? <a href={role.orgHref}>{role.org}</a> : role.org}
                {role.place ? <span>{role.place}</span> : null}
              </p>
              {others.map(({ role: other, months }) => (
                <p key={`${other.org} ${other.title}`} className="dw-role-overlap">
                  {overlapText(other, durationText(months))}
                </p>
              ))}
              {role.summary ? <p className="dw-role-summary">{role.summary}</p> : null}
              {role.did?.length ? (
                <ul className="dw-role-did">
                  {role.did.map((one) => (
                    <li key={one}>{one}</li>
                  ))}
                </ul>
              ) : null}
              {role.outcome ? (
                <p className="dw-role-outcome">
                  <span className="dw-hidden">{outcomeLabel} </span>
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
