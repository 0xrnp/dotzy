/** The address as a browser reads it: without breaks in it, and without spaces around it. */
const clean = (url: string) => url.replace(/[\t\n\r]/g, '').replace(/^[\p{Cc} ]+|[\p{Cc} ]+$/gu, '')

/** An address that is safe to link to: a page on the web, or one of the same site. */
export function linkTo(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined
  const address = clean(url)
  const scheme = /^([^/?#:]*):/.exec(address)?.[1]?.toLowerCase()
  if (address === '' || (scheme !== undefined && scheme !== 'http' && scheme !== 'https')) {
    return undefined
  }
  return address
}

/** Only a whole address of a page on the web. One of the same site would look like the page's own. */
export function webLink(url: unknown): string | undefined {
  const address = linkTo(url)
  return address && /^https?:\/\//i.test(address) && siteOf(address) ? address : undefined
}

export function siteOf(href: string | undefined): string | undefined {
  if (!href || !/^https?:/i.test(href)) return undefined
  try {
    return new URL(href).hostname.replace(/^www\./, '')
  } catch {
    return undefined
  }
}

/** Where a link really goes, and then what the source calls it, if that is something else. */
export function placeOf(href: string | undefined, name: string): string {
  const site = siteOf(href)
  return [site, name === site ? '' : name].filter(Boolean).join(', ')
}
