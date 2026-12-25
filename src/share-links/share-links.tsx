import { type ComponentPropsWithoutRef, type ReactNode, useEffect, useId, useState } from 'react'
import { Button } from '../button'
import { useLive } from '../look/use-live'
import { Wire } from '../wire'
import './share-links.css'

export interface ShareTarget {
  name: string
  /** The address that shares it there. Encode both: `encodeURIComponent(url)`. */
  href: (url: string, title: string) => string
}

export interface ShareLinksProps
  extends Omit<ComponentPropsWithoutRef<'section'>, 'children' | 'className' | 'title'> {
  className?: string | undefined
  /**
   * The full address. When left out it is the page's canonical one, or else the one in the address
   * bar, and the targets need scripts to show.
   */
  url?: string | undefined
  /** The title of the page when left out. */
  title?: string | undefined
  /** Other places. Nothing is loaded from them. */
  targets?: readonly ShareTarget[] | undefined
  label?: ReactNode
  copyLabel?: string | undefined
  copiedLabel?: string | undefined
  copyFailedLabel?: string | undefined
  /** For the share sheet of the system. Shown only where there is one. */
  systemLabel?: string | undefined
  systemFailedLabel?: string | undefined
  /** Read after the name of a target. */
  newTabLabel?: string | undefined
}

const WIRE = { taper: false, swell: 0.6 } as const

const readPage = () => ({
  address:
    document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ??
    location.href.replace(/#.*$/, ''),
  title: document.title,
})

/** Resolves too when the visitor closes the sheet, because that is not a failure. */
async function openSheet(data: ShareData) {
  try {
    await navigator.share(data)
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'AbortError')) throw error
  }
}

function Target({ name, href, newTab }: { name: string; href: string; newTab: string }) {
  const [near, setNear] = useState(false)
  // A mail program is not a page, so a new tab for it would stay empty.
  const page = /^https?:/i.test(href)
  return (
    <a
      className="dz-share-target"
      href={href}
      {...(page ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      onPointerEnter={() => setNear(true)}
      onPointerLeave={() => setNear(false)}
      onFocus={() => setNear(true)}
      onBlur={() => setNear(false)}
    >
      {name}
      {page ? <span className="dz-hidden"> ({newTab})</span> : null}
      <Wire className="dz-share-wire" signal={near ? 'lit' : 'idle'} options={WIRE} />
    </a>
  )
}

/** Ways to pass a page on. It loads nothing and tells nobody. */
export function ShareLinks({
  className,
  onPointerEnter,
  onFocus,
  url,
  title,
  targets = [],
  label = 'Share this',
  copyLabel = 'Copy link',
  copiedLabel = 'Link copied',
  copyFailedLabel = 'Not copied',
  systemLabel = 'Share',
  systemFailedLabel = 'Not shared',
  newTabLabel = 'opens in a new tab',
  ...rest
}: ShareLinksProps) {
  const live = useLive()
  const id = useId()
  const [page, setPage] = useState<ReturnType<typeof readPage>>()
  const address = url ?? page?.address
  const name = title ?? page?.title ?? ''
  /** A router changes the address and the title when this is already there. */
  const lookAgain = () => {
    const now = readPage()
    setPage((old) => (old?.address === now.address && old.title === now.title ? old : now))
  }
  useEffect(lookAgain)
  // Without scripts, and without an address, there is nothing that would work.
  if (!live && (address === undefined || targets.length === 0)) return null

  return (
    <section
      {...rest}
      onPointerEnter={(event) => {
        lookAgain()
        onPointerEnter?.(event)
      }}
      onFocus={(event) => {
        lookAgain()
        onFocus?.(event)
      }}
      aria-labelledby={id}
      className={className ? `dz-share ${className}` : 'dz-share'}
    >
      <span id={id} className="dz-share-label">
        {label}
      </span>
      {live && address !== undefined ? (
        <>
          <Button
            variant="quiet"
            run={() => navigator.clipboard.writeText(address)}
            busyLabel={copyLabel}
            doneLabel={copiedLabel}
            failedLabel={copyFailedLabel}
            onRunError={() => {}}
          >
            {copyLabel}
          </Button>
          {'share' in navigator ? (
            <Button
              variant="quiet"
              run={() => openSheet({ url: address, title: name })}
              doneLabel={systemLabel}
              failedLabel={systemFailedLabel}
              onRunError={() => {}}
            >
              {systemLabel}
            </Button>
          ) : null}
        </>
      ) : null}
      {address === undefined
        ? null
        : targets.map((target) => (
            <Target
              key={target.name}
              name={target.name}
              href={target.href(address, name)}
              newTab={newTabLabel}
            />
          ))}
    </section>
  )
}
