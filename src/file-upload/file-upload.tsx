import { Field } from '@base-ui/react/field'
import {
  type ComponentProps,
  type DragEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import type { Signal } from '../engine/signal'
import { joined, Messages } from '../field/parts'
import { useLocale } from '../look/locale'
import { Wire } from '../wire'
import { formatSize, isAccepted, splitName } from './files'
import { type Upload, type UploadEntry, type UploadStatus, useQueue } from './use-queue'
import './file-upload.css'

export interface FileUploadMessages {
  choose: string
  drop: string
  queued: string
  uploading: string
  done: string
  failed: string
  cancelled: string
  cancel: string
  retry: string
  remove: string
  dismiss: string
  /** Heads the list of refused files. */
  refused: string
  wrongType: string
  tooLarge: (maxSize: string) => string
  tooMany: (maxFiles: number) => string
}

const MESSAGES: FileUploadMessages = {
  choose: 'Choose files',
  drop: 'or drop them here',
  queued: 'waiting',
  uploading: 'uploading',
  done: 'uploaded',
  failed: 'failed',
  cancelled: 'cancelled',
  cancel: 'Cancel',
  retry: 'Retry',
  remove: 'Remove',
  dismiss: 'Dismiss',
  refused: 'Not added',
  wrongType: 'this type of file is not allowed',
  tooLarge: (maxSize) => `larger than ${maxSize}`,
  tooMany: (maxFiles) => (maxFiles === 1 ? 'only one file is allowed' : `over ${maxFiles} files`),
}

export interface FileUploadProps
  extends Omit<ComponentProps<'button'>, 'className' | 'children' | 'type'> {
  label: ReactNode
  /** Does the work for one file. At most 3 run at a time. */
  upload: Upload
  /**
   * Allowed types, as for a file input: ".pdf,image/*". A convenience only.
   * The server must check the type again.
   */
  accept?: string | undefined
  /** Takes more than one file. */
  multiple?: boolean | undefined
  /** In bytes. A convenience only. The server must check the size again. */
  maxSize?: number | undefined
  /** How many files at most, with `multiple`. */
  maxFiles?: number | undefined
  description?: ReactNode
  /** About the field as a whole, such as a missing file. A file that fails says so itself. */
  error?: string | undefined
  /** Called when files are added or removed, or one changes state. Not on progress. */
  onFilesChange?: ((files: UploadEntry[]) => void) | undefined
  /** Called when `upload` rejects. Without it the error goes to the global error handler. */
  onUploadError?: ((error: unknown, file: File) => void) | undefined
  messages?: Partial<FileUploadMessages> | undefined
  className?: string | undefined
}

const SIGNALS: Record<UploadStatus, Signal> = {
  queued: 'idle',
  uploading: 'busy',
  done: 'done',
  failed: 'failed',
  cancelled: 'open',
}
const WIRE = { taper: false, swell: 0.4, sag: 4, gap: 6, every: 60 } as const

interface Refusal {
  id: number
  name: string
  reason: string
}

export function FileUpload({
  label,
  upload,
  accept,
  multiple = false,
  maxSize,
  maxFiles,
  description,
  error,
  onFilesChange,
  onUploadError,
  messages,
  className,
  disabled = false,
  onClick,
  'aria-describedby': describedBy,
  ...rest
}: FileUploadProps) {
  const text = { ...MESSAGES, ...messages }
  const message = disabled ? undefined : error || undefined
  const [refused, setRefused] = useState<Refusal[]>([])
  const [announcement, setAnnouncement] = useState('')
  const [over, setOver] = useState(false)
  const refusals = useRef(0)

  const queue = useQueue(upload, (entry, error) => {
    setAnnouncement(`${entry.file.name} ${text[entry.status]}`)
    if (entry.status === 'failed') {
      if (onUploadError) onUploadError(error, entry.file)
      else reportError(error)
    }
  })
  const { entries } = queue

  const changed = useRef(onFilesChange)
  changed.current = onFilesChange
  const latest = useRef(entries)
  latest.current = entries
  const summary = entries.map((entry) => `${entry.id}:${entry.status}`).join()
  const reported = useRef('')
  useEffect(() => {
    if (summary === reported.current) return
    reported.current = summary
    changed.current?.(latest.current)
  }, [summary])

  const locale = useLocale()
  const receive = (files: File[]) => {
    if (disabled || !files.length) return
    const limit = multiple ? (maxFiles ?? Number.POSITIVE_INFINITY) : 1
    const room = multiple ? limit - entries.length : 1
    const taken: File[] = []
    const turnedAway: Refusal[] = []
    for (const file of files) {
      const reason = !isAccepted(file, accept)
        ? text.wrongType
        : maxSize !== undefined && file.size > maxSize
          ? text.tooLarge(formatSize(maxSize, locale))
          : taken.length >= room
            ? text.tooMany(limit)
            : undefined
      if (reason) turnedAway.push({ id: refusals.current++, name: file.name, reason })
      else taken.push(file)
    }
    // A single file field holds the last good choice.
    if (taken.length) queue.add(taken, !multiple)
    setRefused(turnedAway)
    setAnnouncement(
      turnedAway.map((file) => `${text.refused}: ${file.name}, ${file.reason}.`).join(' '),
    )
  }

  const input = useRef<HTMLInputElement>(null)
  const drop = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const id = useId()

  const carriesFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files')
  const dragOver = (event: DragEvent) => {
    if (!carriesFiles(event)) return
    // Also while disabled, or the browser would open the file in place of the page.
    event.preventDefault()
    event.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
    setOver(!disabled)
  }

  const removeRow = (entryId: number, index: number) => {
    // The focused button leaves the page, so focus moves to the row that takes its place.
    const rows = list.current?.children
    const next = rows?.[index + 1] ?? rows?.[index - 1]
    ;(next?.querySelector('button') ?? drop.current)?.focus()
    queue.remove(entryId)
  }

  return (
    <Field.Root
      className={className ? `dz-upload ${className}` : 'dz-upload'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <span className="dz-field-label" id={`${id}label`}>
        {label}
      </span>
      <button
        {...rest}
        ref={drop}
        type="button"
        disabled={disabled}
        className="dz-upload-drop"
        data-over={over || undefined}
        aria-labelledby={`${id}label ${id}choose ${id}drop`}
        aria-describedby={joined(describedBy, (description || message) && `${id}messages`)}
        onClick={(event) => {
          onClick?.(event)
          if (!event.defaultPrevented) input.current?.click()
        }}
        onDragEnter={dragOver}
        onDragOver={dragOver}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
        }}
        onDrop={(event) => {
          if (!carriesFiles(event)) return
          event.preventDefault()
          setOver(false)
          receive([...event.dataTransfer.files])
        }}
      >
        <span className="dz-upload-choose" id={`${id}choose`}>
          {text.choose}
        </span>{' '}
        <span className="dz-upload-hint" id={`${id}drop`}>
          {text.drop}
        </span>
      </button>
      <div id={`${id}messages`}>
        <Messages description={description} message={message} />
      </div>
      <input
        ref={input}
        type="file"
        hidden
        tabIndex={-1}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          receive([...(event.target.files ?? [])])
          // So that choosing the same file again is a change.
          event.target.value = ''
        }}
      />
      {entries.length ? (
        <ul className="dz-upload-list" ref={list} aria-labelledby={`${id}label`}>
          {entries.map((entry, index) => {
            const { status, progress, file } = entry
            const [head, tail] = splitName(file.name)
            const running = status === 'queued' || status === 'uploading'
            const retriable = status === 'failed' || status === 'cancelled'
            const action = running ? text.cancel : retriable ? text.retry : text.remove
            return (
              <li key={entry.id} className="dz-upload-row" data-status={status}>
                <span className="dz-upload-name" title={file.name}>
                  <span aria-hidden="true" className="dz-upload-head">
                    {head}
                  </span>
                  <span aria-hidden="true" className="dz-upload-tail">
                    {tail}
                  </span>
                  <span className="dz-hidden">{file.name}</span>
                </span>
                <span className="dz-upload-meta">
                  <span>{formatSize(file.size, locale)}</span>
                  <span className="dz-upload-state">
                    {text[status]}
                    {status === 'uploading' && progress !== undefined
                      ? `, ${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`
                      : null}
                  </span>
                </span>
                <span className="dz-upload-actions">
                  {/* One button through every state, so focus stays on it. */}
                  <button
                    type="button"
                    aria-label={`${action} ${file.name}`}
                    onClick={() => {
                      if (running) queue.cancel(entry.id)
                      else if (retriable) queue.retry(entry.id)
                      else removeRow(entry.id, index)
                    }}
                  >
                    {action}
                  </button>
                  {retriable ? (
                    <button
                      type="button"
                      aria-label={`${text.remove} ${file.name}`}
                      onClick={() => removeRow(entry.id, index)}
                    >
                      {text.remove}
                    </button>
                  ) : null}
                </span>
                <Wire
                  className="dz-upload-wire"
                  signal={SIGNALS[status]}
                  value={status === 'uploading' || status === 'failed' ? progress : undefined}
                  options={WIRE}
                />
              </li>
            )
          })}
        </ul>
      ) : null}
      {refused.length ? (
        <div className="dz-upload-refused">
          <span>{text.refused}</span>
          <ul>
            {refused.map((file) => (
              <li key={file.id}>
                <span className="dz-upload-refused-name">{file.name}</span>: {file.reason}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              setRefused([])
              drop.current?.focus()
            }}
          >
            {text.dismiss}
          </button>
        </div>
      ) : null}
      <span role="status" className="dz-hidden">
        {announcement}
      </span>
    </Field.Root>
  )
}
