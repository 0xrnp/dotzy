import { linkTo } from '../sources/address'

const OWN = 'https://own.invalid'

/** The address of a link that cannot do harm by itself: the web, mail, or this site. */
export function safeLink(url: string): string | undefined {
  const mail = /^[\s\p{Cc}]*(mailto:[^\s\p{Cc}]+)[\s\p{Cc}]*$/iu.exec(url)?.[1]
  return mail ?? linkTo(url)
}

/**
 * The site a picture would be loaded from, or `own` for the page's own. `//a.example`, `\\a.example`
 * and `/\a.example` look like paths and are other sites, so the browser's own rules are asked.
 */
export function siteOfPicture(address: string): string | undefined {
  try {
    const url = new URL(address, OWN)
    // With the scheme of the page, `https:a.png` is a path. With another one it is a site.
    if (/^[^/\\?#]*:/.test(address)) return url.hostname
    return url.origin === OWN ? 'own' : url.hostname
  } catch {
    return undefined
  }
}
