import {
  Children,
  type ComponentPropsWithoutRef,
  cloneElement,
  isValidElement,
  type ReactNode,
} from 'react'
import { CodeBlock } from '../code-block'
import { Figure } from '../figure'
import { Heading } from '../heading'
import { textOf } from '../heading/text'
import { Kbd } from '../kbd'
import { Quote } from '../quotes'
import { WideTable } from './wide-table'
import './mdx.css'

/** `react-markdown` also gives every component the piece of the document that it came from. */
type Md<Tag extends keyof HTMLElementTagNameMap> = ComponentPropsWithoutRef<Tag> & {
  node?: unknown
}

const classes = (own: string, given: string | undefined) => (given ? `${own} ${given}` : own)

const h1 = ({ node: _, ...rest }: Md<'h1'>) => <Heading {...rest} level={1} />
const h2 = ({ node: _, ...rest }: Md<'h2'>) => <Heading {...rest} level={2} />
const h3 = ({ node: _, ...rest }: Md<'h3'>) => <Heading {...rest} level={3} />
const h4 = ({ node: _, ...rest }: Md<'h4'>) => <Heading {...rest} level={4} />

/** Without a limit a slip of the finger, such as 1-99999999, would stop the page. */
const MOST_IN_RANGE = 1000
const MOST_LINES = 10_000

/** `2,4-6` is the lines 2, 4, 5 and 6. */
export function readLines(text: string): number[] {
  const lines = new Set<number>()
  let left = MOST_LINES
  for (const part of text.split(',')) {
    const [from = Number.NaN, to = from] = part.split('-').map((n) => Number.parseInt(n, 10))
    if (!(from > 0 && to >= from && to - from < MOST_IN_RANGE)) continue
    for (let line = from; line <= to; line++) {
      if (left === 0) return [...lines]
      left -= 1
      lines.add(line)
    }
  }
  return [...lines]
}

interface CodeProps {
  className?: string
  children?: ReactNode
  'data-title'?: string
  'data-lines'?: string
}

function pre({ node: _, children, className, ...rest }: Md<'pre'>) {
  const [code, ...others] = Children.toArray(children)
  // A page may have a `code` of its own, but a `<b>` in raw HTML is not one.
  const isCode =
    isValidElement<CodeProps>(code) && (typeof code.type !== 'string' || code.type === 'code')
  if (!isCode || others.length > 0) {
    return (
      <pre {...rest} className={className}>
        {children}
      </pre>
    )
  }
  const { 'data-title': title, 'data-lines': lines = '' } = code.props
  return (
    <CodeBlock
      {...rest}
      code={textOf(code)}
      language={/(?:^|\s)language-(\S+)/.exec(code.props.className ?? '')?.[1]}
      filename={title}
      highlightLines={readLines(lines)}
    />
  )
}

type Picture = Md<'img'>

const plainPicture = ({ node: _, alt = '', ...rest }: Picture) => (
  <img loading="lazy" decoding="async" {...rest} alt={alt} />
)

function img(picture: Picture) {
  const { title, ...rest } = picture
  return title ? <Figure caption={title}>{plainPicture(rest)}</Figure> : plainPicture(picture)
}

const isPicture = (part: ReactNode) => isValidElement<Picture>(part) && part.type === img

/** In a sentence a picture stays small, and its title stays a title. */
const inText = (content: ReactNode): ReactNode =>
  Children.map(content, (part) => {
    if (!isValidElement<{ children?: ReactNode }>(part)) return part
    if (isPicture(part)) return plainPicture(part.props)
    // Another component may expect its children just as they are.
    const looked = typeof part.type === 'string' || part.type === a
    return looked && part.props.children
      ? cloneElement(part, undefined, inText(part.props.children))
      : part
  })

/** Markdown puts a picture in a paragraph, where HTML allows no figure. */
function p({ node: _, children, ...rest }: Md<'p'>) {
  const parts = Children.toArray(children)
  const hasCaption = (part: ReactNode) =>
    isValidElement<Picture>(part) && part.type === img && Boolean(part.props.title)
  if (parts.some(hasCaption) && parts.every((part) => isPicture(part) || part === '\n'))
    return <>{children}</>
  return <p {...rest}>{inText(children)}</p>
}

const blockquote = ({ node: _, cite, ...rest }: Md<'blockquote'>) => <Quote {...rest} href={cite} />

const table = ({ node: _, ...rest }: Md<'table'>) => <WideTable {...rest} />

const hr = ({ node: _, className, ...rest }: Md<'hr'>) => (
  <hr {...rest} className={classes('dz-mdx-rule', className)} />
)
const a = ({ node: _, className, children, ...rest }: Md<'a'>) => (
  <a {...rest} className={classes('dz-mdx-link', className)}>
    {children}
  </a>
)
const ul = ({ node: _, className, ...rest }: Md<'ul'>) => (
  <ul {...rest} className={classes('dz-mdx-list', className)} />
)
const ol = ({ node: _, className, ...rest }: Md<'ol'>) => (
  <ol {...rest} className={classes('dz-mdx-list', className)} />
)
const li = ({ node: _, ...rest }: Md<'li'>) => <li {...rest} />
const code = ({ node: _, ...rest }: Md<'code'>) => <code {...rest} />
const kbd = ({ node: _, children, ...rest }: Md<'kbd'>) => <Kbd {...rest} keys={textOf(children)} />

/**
 * The components of this library for the HTML names that MDX and Markdown use. Put the result in an
 * `Article` or in `Prose`, which set the text itself.
 *
 * MDX: `<Post components={mdxComponents} />`, or `<MDXProvider components={mdxComponents}>`.
 * `react-markdown`: `<Markdown components={mdxComponents}>{text}</Markdown>`.
 *
 * Code takes a title and lines to mark from `data-title` and `data-lines` on its `code` element.
 */
export const mdxComponents = {
  h1,
  h2,
  h3,
  h4,
  p,
  pre,
  code,
  img,
  blockquote,
  table,
  hr,
  a,
  ul,
  ol,
  li,
  kbd,
}
