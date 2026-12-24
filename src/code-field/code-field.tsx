import { Field } from '@base-ui/react/field'
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react'
import type { SyntaxKind } from '../look/syntax'
import { Wire } from '../wire'
import './code-field.css'

export interface CodePiece {
  text: string
  /** `quiet` steps back, `strong` stands out, and the theme colours a `SyntaxKind`. */
  kind: 'plain' | 'quiet' | 'strong' | SyntaxKind
}

export interface CodeFieldError {
  message: ReactNode
  /** The line to mark. The first line is 1. */
  line?: number | undefined
}

export interface CodeFieldProps
  extends Omit<ComponentProps<'textarea'>, 'value' | 'defaultValue' | 'children' | 'wrap'> {
  label: ReactNode
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?: Field.Control.Props['onValueChange']
  /** Splits the text into pieces. They must add up to the same text, or none are used. */
  highlight?: ((text: string) => readonly CodePiece[]) | undefined
  error?: CodeFieldError | undefined
  description?: ReactNode
  /** Lines that show without scrolling. */
  rows?: number | undefined
  /** Goes before an error message that has a line. */
  lineLabel?: ((line: number) => string) | undefined
}

/**
 * What decides where a letter goes, for the text area and its copy. Inline,
 * because an app's own `textarea` styles would win over the layer and pull them apart.
 */
const TYPE = {
  boxSizing: 'border-box',
  margin: 0,
  paddingBlock: '12px',
  paddingInline: '14px',
  border: 0,
  font: 'inherit',
  fontVariationSettings: 'inherit',
  letterSpacing: 'inherit',
  textAlign: 'start',
  textIndent: 0,
  textTransform: 'none',
  whiteSpace: 'pre',
  wordSpacing: 'inherit',
} as const
/** More room at the end for the caret and the next letter, or the text area would scroll inside itself. */
const COPY = { ...TYPE, paddingInline: '14px calc(14px + 3ch)' } as const
const WIRE = { taper: false, swell: 0.5, glow: 14, still: true } as const

/** The pieces to draw, each with the place in the text where it starts. */
function split(text: string, highlight: CodeFieldProps['highlight']) {
  let start = 0
  const pieces = highlight?.(text)
    .filter((piece) => piece.text !== '')
    .map((piece) => {
      const placed = { ...piece, start }
      start += piece.text.length
      return placed
    })
  // The real text is transparent, so a wrong copy would show words that are not there.
  return pieces?.map((piece) => piece.text).join('') === text
    ? pieces
    : [{ text, kind: 'plain', start: 0 }]
}

/** A text area for code or plain sentences, with highlighting. */
export function CodeField({
  label,
  value,
  defaultValue = '',
  onValueChange,
  highlight,
  error,
  description,
  rows = 8,
  lineLabel = (line) => `Line ${line}: `,
  disabled = false,
  className,
  style,
  id,
  'aria-describedby': describedBy,
  ...rest
}: CodeFieldProps) {
  const root = useRef<HTMLDivElement>(null)
  const [typed, setTyped] = useState(defaultValue)
  const [focused, setFocused] = useState(false)
  const text = value ?? typed
  const lines = text.split('\n').length

  // Text can also change without an event: before scripts run, and when the form resets.
  useEffect(() => {
    const area = root.current?.querySelector('textarea')
    if (!area) return
    const read = () => setTyped(area.value)
    read()
    const { form } = area
    // The form changes its fields after it has told everyone that it will.
    const reset = () => setTimeout(read)
    form?.addEventListener('reset', reset)
    return () => form?.removeEventListener('reset', reset)
  }, [])

  return (
    <Field.Root
      ref={root}
      className={className ? `dw-code ${className}` : 'dw-code'}
      style={style}
      disabled={disabled}
      invalid={error !== undefined}
    >
      <Field.Label className="dw-code-label">{label}</Field.Label>
      {description ? (
        <Field.Description className="dw-code-description">{description}</Field.Description>
      ) : null}
      <div className="dw-code-box">
        <div className="dw-code-view" style={{ height: `calc(${rows} * 1lh + 26px)` }}>
          <div className="dw-code-sheet">
            {error?.line ? (
              <div
                className="dw-code-mark"
                style={{ top: `calc(12px + ${Math.min(lines, error.line) - 1} * 1lh)` }}
              />
            ) : null}
            <Field.Control
              {...(value === undefined ? { defaultValue } : { value })}
              onValueChange={(next, details) => {
                setTyped(next)
                onValueChange?.(next, details)
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              // The field joins these with its label and messages, so they cannot go on the element.
              id={id}
              aria-describedby={describedBy}
              render={
                <textarea
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  {...rest}
                  rows={1}
                  className="dw-code-input"
                  style={TYPE}
                />
              }
            />
            <div className="dw-code-copy dw-syntax" style={COPY} aria-hidden="true">
              {split(text, highlight).map(({ text, kind, start }) => (
                <span key={start} data-kind={kind}>
                  {text}
                </span>
              ))}
              {/* A last line that is empty has no height without this. */}
              {'\n'}
            </div>
          </div>
        </div>
        <Wire
          className="dw-code-wire"
          signal={error ? 'strained' : focused ? 'lit' : 'idle'}
          value={error && focused ? 1 : undefined}
          options={WIRE}
        />
      </div>
      <div role="status" className="dw-code-status">
        {error ? (
          <Field.Error match className="dw-code-error">
            {error.line ? lineLabel(error.line) : null}
            {error.message}
          </Field.Error>
        ) : null}
      </div>
    </Field.Root>
  )
}
