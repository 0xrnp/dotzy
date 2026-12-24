import { Fragment } from 'react'
import './picture.css'

/** Plain words, with `code` between backticks. */
export function Caption({ children }: { children: string }) {
  let at = 0
  return children.split('`').map((text, i) => {
    const key = at
    at += text.length + 1
    return i % 2 === 1 ? (
      <code key={key} className="ww-picture-code">
        {text}
      </code>
    ) : (
      <Fragment key={key}>{text}</Fragment>
    )
  })
}
