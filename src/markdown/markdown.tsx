import { type ReactNode, useMemo } from 'react'
import type { ProseProps } from '../prose'
import type { MarkdownComponents, MarkdownImages, MarkdownLabels } from './draw'
import { Growing } from './growing'
import { Reader } from './parse'
import { Sheet, styleOf, textIn, waysOf } from './sheet'
import './markdown.css'

export interface MarkdownProps
  extends Omit<ProseProps, 'children' | 'className' | 'dangerouslySetInnerHTML'> {
  className?: string | undefined
  /** The text, in Markdown as on GitHub. */
  children?: string | null | undefined
  /**
   * `true` while more is coming, and `false` when it is all there. What is open at the end is shown
   * as if it were closed, and what is finished is not read or drawn again. Leave it out for a text
   * that does not grow.
   */
  streaming?: boolean | undefined
  /**
   * Your own component in the place of an element, such as `a` for your router's link. Keep the
   * components the same between renders.
   */
  components?: MarkdownComponents | undefined
  /** HTML in the text is never used as HTML. It is shown as `text`, or left out with `drop`. */
  html?: 'text' | 'drop' | undefined
  /**
   * Pictures that load. `own` are those with an address on the page's own site, such as `/hills.png`,
   * and each is asked for as soon as it is drawn. Others are a link, because an address elsewhere
   * can carry away what a model has read. Use `all` for a text that you wrote, or a function for the
   * sites that you trust. `() => false` loads none.
   */
  images?: MarkdownImages | undefined
  /**
   * Draws a formula, for example with KaTeX: `$a$` in a sentence, and `$$` around one of its own,
   * which is `display`. With it `\(a\)` and `\[a\]` are formulas as well. Without it their source is
   * shown as code.
   */
  renderMath?: ((tex: string, display: boolean) => ReactNode) | undefined
  /** The level of a heading with one `#`, to fit the page around it. */
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6 | undefined
  /**
   * Stands before the ids of the headings, and before links to them in the text. Without it an id
   * that is taken gets a number, once scripts run. Give one for text that you did not write: a
   * heading `# Email` would otherwise have the id `email`, which a script or a label may look for.
   */
  idPrefix?: string | undefined
  labels?: Partial<MarkdownLabels> | undefined
}

/**
 * Markdown, drawn with the components of this library. It trusts nothing in the text. Without
 * `streaming` it holds no state, so it can be drawn by a server alone.
 */
export function Markdown({ streaming, ...props }: MarkdownProps) {
  return streaming === undefined ? (
    <Still {...props} />
  ) : (
    <Growing {...props} streaming={streaming} />
  )
}

/** Its hooks are those that a server component has too. */
function Still({
  children,
  components,
  html,
  images,
  renderMath,
  headingLevel,
  idPrefix,
  labels,
  ...rest
}: MarkdownProps) {
  const text = textIn(children)
  const look = useMemo(
    () => ({ components, html, images, renderMath, headingLevel, idPrefix, labels }),
    [components, html, images, renderMath, headingLevel, idPrefix, labels],
  )
  const parsed = useMemo(
    () => new Reader().read(text, { ...waysOf(look), streaming: false }),
    [text, look],
  )
  const style = useMemo(() => styleOf(look), [look])
  return <Sheet {...rest} parsed={parsed} look={style} />
}
