import { type ComponentPropsWithoutRef, useMemo, useState } from 'react'
import { Command, type CommandItem } from '../command'
import { Kbd } from '../kbd'
import type { Post } from '../post-list'
import { Wire } from '../wire'
import './site-frame.css'

export interface SitePage {
  title: string
  href: string
  /** Pages of one kind stay together, such as "Writing". */
  group?: string | undefined
  /** More words that should find it. Not shown. */
  keywords?: readonly string[] | undefined
}

export interface SiteSearchProps
  extends Omit<ComponentPropsWithoutRef<'button'>, 'children' | 'className' | 'type'> {
  className?: string | undefined
  /** Pages that can be found. */
  pages?: readonly SitePage[] | undefined
  /** The same ones as in `PostList`. They are found by summary, tag and series too. */
  posts?: readonly Post[] | undefined
  /** Goes to a page. Give your router's own function, or the browser loads the address. */
  onNavigate?: ((href: string) => void) | undefined
  /** `null` binds no key. */
  hotkey?: string | null | undefined
  label?: string | undefined
  /** Heading above the posts. */
  postsLabel?: string | undefined
  placeholder?: string | undefined
  emptyText?: string | undefined
}

const NONE: readonly never[] = []
const load = (href: string) => location.assign(href)

const toPage =
  (group: string) =>
  ({ title, href, summary = '', tags = [], series }: Post): SitePage => ({
    title,
    href,
    group,
    keywords: [...tags, series?.name ?? '', summary].filter(Boolean),
  })

export function SiteSearch({
  className,
  pages = NONE,
  posts = NONE,
  onNavigate = load,
  hotkey = 'mod+k',
  label = 'Search',
  postsLabel = 'Writing',
  placeholder = 'Search this site',
  emptyText = 'Nothing here with that name',
  onClick,
  ...rest
}: SiteSearchProps) {
  const [open, setOpen] = useState(false)
  const items = useMemo(
    () =>
      [...pages, ...posts.map(toPage(postsLabel))].map(
        ({ title, href, group, keywords }): CommandItem => ({
          id: href,
          label: title,
          group,
          keywords,
          onSelect: () => onNavigate(href),
        }),
      ),
    [pages, posts, postsLabel, onNavigate],
  )
  return (
    <>
      <button
        {...rest}
        type="button"
        className={className ? `dw-site-find ${className}` : 'dw-site-find'}
        onClick={(event) => {
          onClick?.(event)
          if (!event.defaultPrevented) setOpen(true)
        }}
      >
        {label}
        {hotkey ? <Kbd keys={hotkey} /> : null}
        <Wire className="dw-site-wire" signal={open ? 'lit' : 'idle'} />
      </button>
      <Command
        items={items}
        open={open}
        onOpenChange={setOpen}
        hotkey={hotkey ?? undefined}
        label={label}
        placeholder={placeholder}
        emptyText={emptyText}
      />
    </>
  )
}
