import type { ComponentPropsWithRef, ReactElement } from 'react'

/** Everything the library puts on a link. Spread all of it onto your router's link. */
export type LinkProps = ComponentPropsWithRef<'a'> & { href: string }

/**
 * Draws a link with a router's own component:
 * `(props) => <NextLink {...props} />` or `(props) => <Link to={props.href} {...props} />`.
 */
export type RenderLink = (props: LinkProps) => ReactElement

export const plainLink: RenderLink = (props) => <a {...props} />
