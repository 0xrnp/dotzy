/** What a browser leaves out of an address before it reads it, so that nothing can hide there. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: exactly these are what to remove
const LEFT_OUT = /[\u0000-\u0020]/g

/** An address that is safe to link to: a page on the web, or one of the same site. */
export function linkTo(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined
  const address = url.replace(LEFT_OUT, '')
  const scheme = /^([^/?#:]*):/.exec(address)?.[1]?.toLowerCase()
  if (address === '' || (scheme !== undefined && scheme !== 'http' && scheme !== 'https')) {
    return undefined
  }
  return address
}

export function siteOf(href: string | undefined): string | undefined {
  if (!href || !/^https?:/i.test(href)) return undefined
  try {
    return new URL(href).hostname.replace(/^www\./, '')
  } catch {
    return undefined
  }
}
