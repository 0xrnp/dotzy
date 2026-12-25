import type { ComponentPropsWithRef, ReactElement } from 'react'

/** Everything the library puts on a link. Spread all of it onto your router's link. */
export type LinkProps = ComponentPropsWithRef<'a'> & { href: string }

/**
 * Draws a link with a router's own component:
 * `(props) => <NextLink {...props} />` or `(props) => <Link to={props.href} {...props} />`.
 */
export type RenderLink = (props: LinkProps) => ReactElement

/** An ordinary link. What is used without `renderLink`, and a start for one of your own. */
export const plainLink: RenderLink = (props) => <a {...props} />
