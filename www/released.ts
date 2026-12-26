/**
 * Turn this on at launch, when the repository is public and the package is on npm. Until then the
 * site says `NOT_YET`, has no links to the repository, which nobody else can open, and does not hand
 * out the source of the components.
 */
export const RELEASED = false

/** Turn this on when people may hear of it. Until then search engines are asked to stay away. */
export const LISTED = false

export const NOT_YET =
  'Dotzy is not released yet, so the install commands do not work until launch day.'
