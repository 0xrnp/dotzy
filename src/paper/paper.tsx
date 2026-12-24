import type { ComponentPropsWithoutRef } from 'react'
import './paper.css'

export type Confidence = 'strong' | 'mixed' | 'weak'

export interface Paper {
  title: string
  authors?: string | readonly string[] | undefined
  year?: number | string | undefined
  venue?: string | undefined
  url?: string | undefined
}

export interface PaperClaim {
  /** What the paper says, in its own terms. */
  claim: string
  /** What the paper shows for it. */
  evidence: string
  /** How much the reader believes it. */
  confidence: Confidence
  /** The reader's own words. */
  myNote?: string | undefined
}

export interface PaperLabels {
  inOneSentence: string
  claims: string
  claim: string
  evidence: string
  confidence: string
  strong: string
  mixed: string
  weak: string
  note: string
  doesNotShow: string
  wouldTry: string
  empty: string
}

const LABELS: PaperLabels = {
  inOneSentence: 'In one sentence (my summary)',
  claims: 'What the paper claims, and what I make of it',
  claim: 'The paper claims',
  evidence: 'Its evidence',
  confidence: 'My confidence',
  strong: 'strong',
  mixed: 'mixed',
  weak: 'weak',
  note: 'My note',
  doesNotShow: 'What it does not show (my reading)',
  wouldTry: 'What I would try',
  empty: 'No claims written down yet',
}

export interface PaperBreakdownProps
  extends Omit<ComponentPropsWithoutRef<'section'>, 'children' | 'className'> {
  className?: string | undefined
  paper: Paper
  claims: readonly PaperClaim[]
  /** A warning that belongs above everything, such as that the paper is a preprint. */
  notice?: string | undefined
  inOneSentence?: string | undefined
  doesNotShow?: readonly string[] | undefined
  wouldTry?: readonly string[] | undefined
  headingLevel?: 2 | 3 | 4 | undefined
  labels?: Partial<PaperLabels> | undefined
}

export function PaperBreakdown({
  className,
  paper,
  claims,
  notice,
  inOneSentence,
  doesNotShow = [],
  wouldTry = [],
  headingLevel = 2,
  labels,
  ...rest
}: PaperBreakdownProps) {
  const words = { ...LABELS, ...labels }
  const Title = `h${headingLevel}` as const
  const Part = `h${headingLevel + 1}` as 'h3' | 'h4' | 'h5'
  const { title, authors, year, venue, url } = paper
  const by = [typeof authors === 'string' ? authors : authors?.join(', '), year, venue]
    .filter(Boolean)
    .join(' · ')

  return (
    <section {...rest} className={className ? `ww-paper ${className}` : 'ww-paper'}>
      {notice ? <p className="ww-paper-notice">{notice}</p> : null}
      <Title className="ww-paper-title">{url ? <a href={url}>{title}</a> : title}</Title>
      {by ? <p className="ww-paper-by">{by}</p> : null}
      {inOneSentence ? (
        <div className="ww-paper-mine">
          <Part>{words.inOneSentence}</Part>
          <p>{inOneSentence}</p>
        </div>
      ) : null}
      <Part>{words.claims}</Part>
      {claims.length === 0 ? <p className="ww-paper-by">{words.empty}</p> : null}
      <ol className="ww-paper-claims">
        {claims.map((each) => (
          <li key={each.claim}>
            <dl className="ww-paper-theirs">
              <dt>{words.claim}</dt>
              <dd className="ww-paper-claim">{each.claim}</dd>
              <dt>{words.evidence}</dt>
              <dd>{each.evidence}</dd>
            </dl>
            <dl className="ww-paper-mine" data-confidence={each.confidence}>
              <dt>{words.confidence}</dt>
              <dd className="ww-paper-confidence">{words[each.confidence]}</dd>
              {each.myNote ? (
                <>
                  <dt>{words.note}</dt>
                  <dd>{each.myNote}</dd>
                </>
              ) : null}
            </dl>
          </li>
        ))}
      </ol>
      {(
        [
          [words.doesNotShow, doesNotShow],
          [words.wouldTry, wouldTry],
        ] as const
      ).map(([heading, lines]) =>
        lines.length > 0 ? (
          <div key={heading} className="ww-paper-mine">
            <Part>{heading}</Part>
            <ul>
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        ) : null,
      )}
    </section>
  )
}
