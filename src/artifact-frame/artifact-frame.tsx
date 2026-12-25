import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactNode,
  useDeferredValue,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import { CodeBlock } from '../code-block'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { highlightCode } from '../highlight'
import { Icon } from '../look/icon'
import { Menu } from '../menu'
import { ScrollArea } from '../scroll-area'
import { JumpButton, useFollow } from '../scroll-area/follow'
import { linkTo } from '../sources/address'
import { Status } from '../status'
import '../tabs/tabs.css'
import { exact, readable, visibleIn } from '../thinking/visible'
import { Wire } from '../wire'
import { Safe } from './safe'
import './artifact-frame.css'

export interface ArtifactVersion {
  id: string
  /** What is new in it, in a few words. */
  note?: string | undefined
  /** Shown under `Code`, and what the copy button takes. */
  code?: string | undefined
}

export type ArtifactView = 'preview' | 'code'
export type ArtifactState = 'streaming' | 'done' | 'failed'

export interface ArtifactFrameLabels {
  preview: string
  code: string
  /** Names the two views. */
  views: string
  copy: string
  copied: string
  notCopied: string
  open: string
  close: string
  version: (number: number, all: number) => string
  /** One line in the list of versions. */
  choice: (number: number, note: string | undefined) => string
  older: string
  newer: string
  /** On the button that goes to a version that came while the reader looks at an old one. */
  ready: (number: number) => string
  states: Record<ArtifactState, string>
  retry: string
  /** In place of a preview that broke. */
  broken: ReactNode
  /** Goes to the newest line of code. */
  jump: string
}

const LABELS: ArtifactFrameLabels = {
  preview: 'Preview',
  code: 'Code',
  views: 'Views',
  copy: 'Copy',
  copied: 'Copied',
  notCopied: 'Not copied',
  open: 'Open',
  close: 'Close',
  version: (number, all) => `Version ${number} of ${all}`,
  choice: (number, note) => (note ? `${number}. ${note}` : `Version ${number}`),
  older: 'Older version',
  newer: 'Newer version',
  ready: (number) => `See version ${number}`,
  states: { streaming: 'Writing', done: 'Ready', failed: 'Not finished' },
  retry: 'Try again',
  broken: 'This version does not run. Its code is still there',
  jump: 'Newest line',
}

export interface ArtifactFrameProps
  extends Omit<
    ComponentPropsWithoutRef<'section'>,
    'children' | 'className' | 'title' | 'color' | 'onError'
  > {
  className?: string | undefined
  title: ReactNode
  /** The preview. With versions, a function that gets the one to show. */
  children: ReactNode | ((version: ArtifactVersion | undefined) => ReactNode)
  /** From the oldest to the newest. */
  versions?: readonly ArtifactVersion[] | undefined
  /** The id of the version to show. */
  version?: string | undefined
  /** The newest one when left out, also when a newer one comes. */
  defaultVersion?: string | undefined
  onVersionChange?: ((id: string) => void) | undefined
  /** For something without versions. */
  code?: string | undefined
  /** Colours the code, as in `CodeBlock`. */
  language?: string | undefined
  /** The preview or the code. The code is there when a version has some. */
  view?: ArtifactView | undefined
  defaultView?: ArtifactView | undefined
  onViewChange?: ((view: ArtifactView) => void) | undefined
  /** Whether the newest version is still being written. */
  state?: ArtifactState | undefined
  /** What went wrong, beside a state of `failed`. */
  error?: ReactNode
  onRetry?: (() => void) | undefined
  /** Where it stands on a page of its own. */
  href?: string | undefined
  /** Opens it in your own way, instead of `href`. */
  onOpen?: ((version: ArtifactVersion | undefined) => void) | undefined
  /** Shows a button to close the frame. Closing it is yours. */
  onClose?: (() => void) | undefined
  /** Called when the preview throws while it renders. */
  onPreviewError?: ((error: unknown) => void) | undefined
  /** Of the whole frame, so that nothing around it moves while it is written. Pixels, or any CSS length. */
  height?: number | string | undefined
  color?: Tone | undefined
  headingLevel?: 2 | 3 | 4 | undefined
  labels?: Partial<ArtifactFrameLabels> | undefined
}

const SIGNALS: Record<ArtifactState, Signal> = {
  streaming: 'busy',
  done: 'done',
  failed: 'failed',
}
const WIRE = { taper: false, swell: 0.6, sag: 5, gap: 6, every: 70 } as const

/** A made thing beside the chat: what it is, its code, and every version of it. */
export function ArtifactFrame({
  className,
  title,
  children,
  versions: given = [],
  version,
  defaultVersion,
  onVersionChange,
  code: plainCode,
  language,
  view: givenView,
  defaultView = 'preview',
  onViewChange,
  state = 'done',
  error,
  onRetry,
  href,
  onOpen,
  onClose,
  onPreviewError,
  height = 480,
  color,
  headingLevel = 3,
  labels,
  style,
  ...rest
}: ArtifactFrameProps) {
  const words = { ...LABELS, ...labels }
  const name = useId()
  const Heading = `h${headingLevel}` as const
  const [pickedView, setPickedView] = useState(defaultView)
  /** Nothing follows the newest one. */
  const [picked, setPicked] = useState(defaultVersion)
  const [moved, setMoved] = useState('')

  // The same id twice is one version, as it was given last.
  const versions = [...new Map(given.map((one) => [one.id, one])).values()]
  const newest = versions.length - 1
  const wanted = version ?? picked
  const found = versions.findIndex(({ id }) => id === wanted)
  const at = found < 0 ? newest : found
  const shown = versions[at]
  const code = shown ? shown.code : plainCode
  const hasCode = code !== undefined || versions.some((one) => one.code !== undefined)
  const view = hasCode ? (givenView ?? pickedView) : 'preview'
  const writes = state === 'streaming' && at === newest

  const go = (index: number) => {
    const next = versions[index]
    if (!next || index === at) return
    setPicked(index === newest ? undefined : next.id)
    setMoved(words.version(index + 1, versions.length))
    onVersionChange?.(next.id)
  }
  const look = (next: ArtifactView) => {
    setPickedView(next)
    onViewChange?.(next)
  }

  // The code is made once someone looks at it, and then stays, with the place they scrolled to.
  const [seenCode, setSeenCode] = useState(view === 'code')
  if (view === 'code' && !seenCode) setSeenCode(true)

  const link = href === undefined ? undefined : linkTo(href)
  const ready = newest > at && versions.length > 1
  const news = useNews(state, words.states)
  const preview = typeof children === 'function' ? children : () => children

  return (
    <section
      aria-labelledby={name}
      {...rest}
      className={className ? `dw-artifact ${className}` : 'dw-artifact'}
      style={
        {
          '--dw-artifact-height': typeof height === 'number' ? `${height}px` : height,
          ...style,
        } as CSSProperties
      }
    >
      <div className="dw-artifact-head">
        <Heading id={name} className="dw-artifact-title">
          {visibleIn(title, readable)}
        </Heading>
        {state === 'done' ? null : (
          <Status signal={SIGNALS[state]} color={color} className="dw-artifact-state">
            {words.states[state]}
          </Status>
        )}
        <div className="dw-artifact-actions">
          {code === undefined ? null : (
            <Button
              variant="quiet"
              size="small"
              doneLabel={words.copied}
              failedLabel={words.notCopied}
              run={() => navigator.clipboard.writeText(code)}
              // The button says that it failed. There is nothing more to do about it.
              onRunError={() => {}}
            >
              {words.copy}
            </Button>
          )}
          {onOpen ? (
            <Button variant="quiet" size="small" onClick={() => onOpen(shown)}>
              {words.open}
            </Button>
          ) : link === undefined ? null : (
            <a
              className="dw-button"
              data-variant="quiet"
              data-size="small"
              href={link}
              target="_blank"
              rel="noreferrer"
            >
              <span className="dw-button-label">{words.open}</span>
              <Wire className="dw-button-wire" options={WIRE} />
            </a>
          )}
          {onClose ? (
            <button
              type="button"
              className="dw-artifact-sign"
              aria-label={words.close}
              onClick={onClose}
            >
              <Icon name="close" />
            </button>
          ) : null}
        </div>
      </div>

      {state === 'failed' && (error || onRetry) ? (
        <div className="dw-artifact-error">
          <span>{visibleIn(error, readable)}</span>
          {onRetry ? (
            <Button variant="quiet" size="small" onClick={onRetry}>
              {words.retry}
            </Button>
          ) : null}
        </div>
      ) : null}

      <BaseTabs.Root
        className="dw-artifact-body"
        aria-busy={state === 'streaming' || undefined}
        value={view}
        onValueChange={(next: ArtifactView) => look(next)}
      >
        {hasCode || versions.length > 1 ? (
          <div className="dw-artifact-bar">
            {hasCode ? (
              <BaseTabs.List className="dw-tabs-list" aria-label={words.views}>
                {(['preview', 'code'] as const).map((one) => (
                  <BaseTabs.Tab key={one} className="dw-tabs-tab" value={one}>
                    {words[one]}
                  </BaseTabs.Tab>
                ))}
                <BaseTabs.Indicator className="dw-tabs-indicator">
                  <Wire className="dw-tabs-wire" signal="lit" />
                </BaseTabs.Indicator>
              </BaseTabs.List>
            ) : null}
            {versions.length > 1 ? (
              <div className="dw-artifact-versions">
                {ready ? (
                  <button
                    type="button"
                    className="dw-artifact-ready"
                    onClick={(event) => {
                      // This button goes, and its neighbour takes the focus.
                      event.currentTarget.parentElement
                        ?.querySelector<HTMLElement>('.dw-artifact-version')
                        ?.focus()
                      go(newest)
                    }}
                  >
                    {words.ready(versions.length)}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="dw-artifact-sign"
                  aria-label={words.older}
                  aria-disabled={at === 0 || undefined}
                  onClick={() => go(at - 1)}
                >
                  <Icon name="left" />
                </button>
                <Menu
                  align="end"
                  trigger={
                    <button type="button" className="dw-artifact-version">
                      {words.version(at + 1, versions.length)}
                    </button>
                  }
                  // The newest first, because that is what most people look for.
                  items={versions
                    .map((one, i) => ({
                      label: words.choice(i + 1, one.note && readable(one.note)),
                      onSelect: () => go(i),
                    }))
                    .reverse()}
                />
                <button
                  type="button"
                  className="dw-artifact-sign"
                  aria-label={words.newer}
                  aria-disabled={at === newest || undefined}
                  onClick={() => go(at + 1)}
                >
                  <Icon name="right" />
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
        <BaseTabs.Panel className="dw-artifact-preview" value="preview" keepMounted>
          <Safe
            attempt={`${shown?.id ?? ''} ${state} ${code ?? ''}`}
            onError={onPreviewError}
            fallback={<p className="dw-artifact-broken">{words.broken}</p>}
          >
            {preview(shown)}
          </Safe>
        </BaseTabs.Panel>
        {seenCode ? (
          <BaseTabs.Panel className="dw-artifact-code" value="code" tabIndex={-1} keepMounted>
            <Lines
              key={shown?.id ?? ''}
              label={words.code}
              code={code ?? ''}
              language={language}
              follows={writes && view === 'code'}
              jump={words.jump}
            />
          </BaseTabs.Panel>
        ) : null}
      </BaseTabs.Root>
      <span role="status" className="dw-hidden">
        {news}
      </span>
      <span role="status" className="dw-hidden">
        {moved}
      </span>
    </section>
  )
}

interface LinesProps {
  label: string
  code: string
  language: string | undefined
  follows: boolean
  jump: string
}

function Lines({ label, code, language, follows, jump }: LinesProps) {
  const { content, away, follow } = useFollow<HTMLDivElement>({ enabled: follows })
  // Colouring a long file can wait for a moment when nobody types or scrolls.
  const later = useDeferredValue(code)
  return (
    <>
      <ScrollArea label={label} className="dw-artifact-lines">
        <div ref={content}>
          <CodeBlock code={later} language={language} lineNumbers highlight={coloured(language)} />
        </div>
      </ScrollArea>
      <JumpButton shown={away} onClick={follow}>
        {jump}
      </JumpButton>
    </>
  )
}

/** Only what is drawn changes. The copy button takes the code as it is. */
const coloured = (language: string | undefined) => (code: string) =>
  (language ? highlightCode(code, language) : [{ text: code, kind: 'plain' }]).map((token) => ({
    ...token,
    text: exact(token.text),
  }))

/** How it ended, for people who cannot see it. One that was ready before they came is no news. */
function useNews(state: ArtifactState, words: Record<ArtifactState, string>) {
  const before = useRef(state)
  const [changed, setChanged] = useState(false)
  useEffect(() => {
    if (before.current !== state) setChanged(true)
    before.current = state
  }, [state])
  return changed ? words[state] : null
}
