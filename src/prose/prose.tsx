import type { ComponentPropsWithoutRef } from 'react'
import './prose.css'

export type ProseProps = ComponentPropsWithoutRef<'div'>

/** Styles the plain HTML that Markdown turns into. It does not parse or sanitise anything. */
export function Prose({ className, ...rest }: ProseProps) {
  return <div {...rest} className={className ? `ww-prose ${className}` : 'ww-prose'} />
}
