import {
  type ClipboardEvent,
  type ComponentProps,
  type DragEvent,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import type { Signal } from '../engine/signal'
import { Icon } from '../look/icon'
import { Wire } from '../wire'
import './prompt-input.css'

export interface PromptAttachment {
  id: string
  name: string
  /** Sending waits while one is uploading. */
  state?: 'uploading' | 'done' | 'failed' | undefined
  /** From 0 to 1, when the length is known. */
  progress?: number | undefined
}

export interface PromptInputLabels {
  send: string
  stop: string
  attach: string
  remove: (name: string) => string
  uploading: string
  attachmentFailed: string
  drop: string
  sending: string
  notSent: string
  left: (characters: number) => string
  over: (characters: number) => string
}

const LABELS: PromptInputLabels = {
  send: 'Send',
  stop: 'Stop',
  attach: 'Attach files',
  remove: (name) => `Remove ${name}`,
  uploading: 'uploading',
  attachmentFailed: 'not uploaded',
  drop: 'Drop files to attach them',
  sending: 'Sending',
  notSent: 'Not sent. Your text is still here.',
  left: (characters) => `${characters} left`,
  over: (characters) => `${characters} over the limit`,
}

export interface PromptInputProps
  extends Omit<
    ComponentProps<'textarea'>,
    'className' | 'children' | 'value' | 'defaultValue' | 'onSubmit' | 'maxLength' | 'rows'
  > {
  className?: string | undefined
  label: string
  /**
   * Sends the text. Return a promise that settles once the message is accepted: the draft stays
   * until then, and stays for good if it rejects. Turning `state` to `streaming` also accepts it.
   */
  onSubmit: (value: string) => unknown
  /** Called when sending fails, after the reader has been told. */
  onSubmitError?: ((error: unknown) => void) | undefined
  /** Stops the answer. While one is coming, the send button calls this. */
  onStop?: (() => void) | undefined
  /** `streaming` turns the send button into a stop button. */
  state?: 'idle' | 'streaming' | undefined
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?: ((value: string) => void) | undefined
  /** Files that go with the message. */
  attachments?: readonly PromptAttachment[] | undefined
  /** Receives files that are chosen, pasted or dropped. Without it, files are ignored. */
  onAttach?: ((files: File[]) => void) | undefined
  /** Called with the id of the file to take off. */
  onRemoveAttachment?: ((id: string) => void) | undefined
  /** Controls beside the attach button, such as a choice of model. */
  actions?: ReactNode
  /** A longer text can be typed, so nothing is cut off, but not sent. */
  maxLength?: number | undefined
  /** Stands behind the text, letter under letter. `useMentions` draws its dots there. */
  marks?: ReactNode
  labels?: Partial<PromptInputLabels> | undefined
}

const WIRE = { taper: false, swell: 0.5, sag: 5, gap: 7, every: 70, still: true } as const
const SMALL_WIRE = { taper: false, swell: 0.3, sag: 3, gap: 4, every: 30, glow: 8 } as const
const UPLOADS: Record<NonNullable<PromptAttachment['state']>, Signal> = {
  uploading: 'busy',
  done: 'done',
  failed: 'failed',
}

export function PromptInput({
  className,
  label,
  onSubmit,
  onSubmitError,
  onStop,
  state = 'idle',
  value: controlled,
  defaultValue = '',
  onValueChange,
  attachments = [],
  onAttach,
  onRemoveAttachment,
  actions,
  maxLength,
  marks,
  labels,
  disabled = false,
  readOnly = false,
  ref,
  onFocus,
  onBlur,
  onKeyDown,
  onPaste,
  ...rest
}: PromptInputProps) {
  const words = { ...LABELS, ...labels }
  const id = useId()
  const [typed, setTyped] = useState(defaultValue)
  const value = controlled ?? typed
  const [phase, setPhase] = useState<'idle' | 'sending' | 'failed'>('idle')
  const [focused, setFocused] = useState(false)
  const [over, setOver] = useState(false)
  const root = useRef<HTMLFieldSetElement>(null)
  const chooser = useRef<HTMLInputElement>(null)
  /** The message on its way. A new object each time, so a late answer is not taken for this one. */
  const sending = useRef<object | null>(null)

  const change = (next: string) => {
    setTyped(next)
    onValueChange?.(next)
  }
  const accepted = () => {
    sending.current = null
    setPhase('idle')
    change('')
  }

  const streaming = state === 'streaming'
  const latest = useRef(accepted)
  latest.current = accepted
  useEffect(() => {
    if (streaming && sending.current) latest.current()
  }, [streaming])

  const excess = maxLength === undefined ? 0 : value.length - maxLength
  const nearLimit = maxLength !== undefined && value.length >= maxLength * 0.9
  const uploading = attachments.some((file) => file.state === 'uploading')
  const blank = value.trim() === '' && attachments.length === 0
  const ready =
    !disabled && !streaming && phase !== 'sending' && !blank && !uploading && excess <= 0

  const send = async () => {
    // The ref, not the state, because two presses can arrive before a render.
    if (!ready || sending.current) return
    const message = {}
    sending.current = message
    setPhase('sending')
    try {
      await onSubmit(value)
      if (sending.current === message) accepted()
    } catch (error) {
      if (sending.current === message) {
        sending.current = null
        setPhase('failed')
      }
      onSubmitError?.(error)
    }
  }

  const attach = (files: FileList | null) => {
    if (files?.length && !disabled) onAttach?.([...files])
  }
  const carriesFiles = (event: DragEvent) =>
    Boolean(onAttach) && event.dataTransfer.types.includes('Files')
  const dragOver = (event: DragEvent) => {
    if (!carriesFiles(event)) return
    // Also while disabled, or the browser would open the file in place of the page.
    event.preventDefault()
    event.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
    setOver(!disabled)
  }

  const signal: Signal =
    phase === 'failed'
      ? 'failed'
      : streaming || phase === 'sending'
        ? 'busy'
        : excess > 0
          ? 'strained'
          : over
            ? 'live'
            : focused
              ? 'lit'
              : 'idle'

  const focusText = () => root.current?.querySelector('textarea')?.focus()

  return (
    <fieldset
      ref={root}
      className={className ? `dz-prompt ${className}` : 'dz-prompt'}
      data-disabled={disabled || undefined}
      onDragEnter={dragOver}
      onDragOver={dragOver}
      onDragLeave={(event) => {
        const to = event.relatedTarget
        if (!(to instanceof Node && event.currentTarget.contains(to))) setOver(false)
      }}
      onDrop={(event) => {
        if (!carriesFiles(event)) return
        event.preventDefault()
        setOver(false)
        attach(event.dataTransfer.files)
      }}
    >
      {attachments.length > 0 ? (
        <ul className="dz-prompt-files">
          {attachments.map(({ id: key, name, state: upload = 'done', progress }) => (
            <li key={key} data-state={upload}>
              <span className="dz-prompt-file-name">{name}</span>
              {upload === 'done' ? null : (
                <span className="dz-prompt-file-state">
                  {upload === 'uploading' ? words.uploading : words.attachmentFailed}
                </span>
              )}
              {onRemoveAttachment ? (
                <button
                  type="button"
                  aria-label={words.remove(name)}
                  onClick={() => {
                    onRemoveAttachment(key)
                    focusText()
                  }}
                >
                  <Icon name="close" />
                </button>
              ) : null}
              <Wire
                className="dz-prompt-file-wire"
                signal={UPLOADS[upload]}
                value={upload === 'done' ? undefined : progress}
                options={SMALL_WIRE}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {/* A hidden copy of the text gives the box its height. */}
      <div className="dz-prompt-grow" data-value={value}>
        {marks}
        <textarea
          enterKeyHint="send"
          {...rest}
          ref={ref}
          rows={1}
          className="dz-prompt-text"
          aria-label={label}
          aria-describedby={`${id}note`}
          aria-invalid={excess > 0 || undefined}
          disabled={disabled}
          readOnly={readOnly || phase === 'sending'}
          value={value}
          onChange={(event) => {
            change(event.target.value)
            setPhase('idle')
          }}
          onFocus={(event) => {
            onFocus?.(event)
            setFocused(true)
          }}
          onBlur={(event) => {
            onBlur?.(event)
            setFocused(false)
          }}
          onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
            onKeyDown?.(event)
            if (event.defaultPrevented || event.key !== 'Enter' || event.shiftKey) return
            // Safari ends composing just before this event, and 229 is all that is left of it.
            if (event.nativeEvent.isComposing || event.keyCode === 229) return
            event.preventDefault()
            void send()
          }}
          onPaste={(event: ClipboardEvent<HTMLTextAreaElement>) => {
            onPaste?.(event)
            const { files, types } = event.clipboardData
            // Text copied from an office app carries a picture of itself. The text is wanted.
            if (event.defaultPrevented || !onAttach || !files.length) return
            if (types.includes('text/plain')) return
            event.preventDefault()
            attach(files)
          }}
        />
      </div>
      <Wire className="dz-prompt-wire" signal={signal} options={WIRE} />
      <div className="dz-prompt-bar">
        <div className="dz-prompt-actions">
          {onAttach ? (
            <>
              <Button variant="quiet" disabled={disabled} onClick={() => chooser.current?.click()}>
                {words.attach}
              </Button>
              <input
                ref={chooser}
                type="file"
                hidden
                multiple
                tabIndex={-1}
                onChange={(event) => {
                  attach(event.target.files)
                  // So that choosing the same file again is a change.
                  event.target.value = ''
                }}
              />
            </>
          ) : null}
          {actions}
        </div>
        <div className="dz-prompt-end">
          <span id={`${id}note`} className="dz-prompt-note" data-over={excess > 0 || undefined}>
            {over
              ? words.drop
              : excess > 0
                ? words.over(excess)
                : nearLimit
                  ? words.left(-excess)
                  : null}
          </span>
          <Button
            className="dz-prompt-send"
            disabled={streaming ? !onStop : !ready}
            onClick={() => {
              if (streaming) onStop?.()
              else void send()
              // The button may be disabled next, which would drop the focus.
              focusText()
            }}
          >
            {streaming ? words.stop : phase === 'sending' ? words.sending : words.send}
          </Button>
        </div>
      </div>
      <div role="status" className="dz-prompt-failed">
        {phase === 'failed' ? words.notSent : null}
      </div>
    </fieldset>
  )
}
