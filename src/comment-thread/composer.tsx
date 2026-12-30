import { type KeyboardEvent, useEffect, useRef } from 'react'
import { Button } from '../button'
import { isComposing } from '../form/composing'
import { type Mention, type MentionLabels, type MentionSource, useMentions } from '../mention-field'
import { PromptInput, type PromptInputLabels } from '../prompt-input'

export interface CommentDraft {
  text: string
  /** Those in the text, when there are `mentionSources`. */
  mentions: readonly Mention[]
  /** The id of the comment it replies to. */
  replyTo?: string | undefined
}

export interface ComposerProps {
  label: string
  placeholder?: string | undefined
  replyTo?: string | undefined
  onSend: (draft: CommentDraft) => unknown
  onSendError?: ((error: unknown) => void) | undefined
  /** Called when it was sent, and by a button. Without it the field stays. */
  onClose?: (() => void) | undefined
  cancelLabel: string
  sources: readonly MentionSource[]
  labels?: Partial<PromptInputLabels> | undefined
  mentionLabels?: Partial<MentionLabels> | undefined
}

/** The field to write in. It keeps its text by itself, so that typing draws nothing else anew. */
export function Composer({
  label,
  placeholder,
  replyTo,
  onSend,
  onSendError,
  onClose,
  cancelLabel,
  sources,
  labels,
  mentionLabels,
}: ComposerProps) {
  const box = useRef<HTMLDivElement>(null)
  const { value, setValue, props, list } = useMentions({ sources, labels: mentionLabels })
  const own =
    sources.length > 0
      ? props
      : { value: value.text, onValueChange: (text: string) => setValue({ text, mentions: [] }) }
  const opened = useRef(onClose !== undefined)
  useEffect(() => {
    if (opened.current) box.current?.querySelector('textarea')?.focus()
  }, [])

  return (
    <div ref={box} className="dz-thread-composer">
      <PromptInput
        {...own}
        label={label}
        placeholder={placeholder}
        labels={labels}
        onSubmit={async () => {
          await onSend({ ...value, replyTo })
          onClose?.()
        }}
        onSubmitError={onSendError}
        onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
          if (sources.length > 0) props.onKeyDown?.(event)
          if (event.defaultPrevented || !onClose || isComposing(event)) return
          // With a text in it, one key is too little to lose it by.
          if (event.key !== 'Escape' || value.text.trim() !== '') return
          event.preventDefault()
          event.stopPropagation()
          onClose()
        }}
        actions={
          onClose ? (
            <Button variant="quiet" size="small" onClick={onClose}>
              {cancelLabel}
            </Button>
          ) : null
        }
      />
      {sources.length > 0 ? list : null}
    </div>
  )
}
