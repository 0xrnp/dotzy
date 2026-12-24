/** What the form components share. */
import { Field } from '@base-ui/react/field'
import { type ReactNode, useCallback, useId, useState } from 'react'
import './field.css'

/** A controlled or uncontrolled value. An uncontrolled one goes back to the start on form reset. */
export function useHeld<T>(value: T | undefined, initial: T) {
  const [first] = useState(initial)
  const [held, setHeld] = useState(first)
  // A ref for any element inside the form. Base UI controls do not hear a reset themselves.
  const ref = useCallback(
    (node: Element | null) => {
      const form = node?.closest('form')
      const reset = () => setHeld(first)
      form?.addEventListener('reset', reset)
      return () => form?.removeEventListener('reset', reset)
    },
    [first],
  )
  return [value === undefined ? held : value, setHeld, ref] as const
}

/** Ids for an ARIA attribute, without the missing ones. */
export const joined = (...ids: (ReactNode | undefined)[]) =>
  ids.filter((id) => typeof id === 'string' && id !== '').join(' ') || undefined

export function Head({
  children,
  required,
  requiredLabel = 'required',
}: {
  children: ReactNode
  required?: boolean | undefined
  requiredLabel?: ReactNode
}) {
  return (
    <div className="ww-field-head">
      {children}
      {required ? (
        <span className="ww-field-required" aria-hidden="true">
          {requiredLabel}
        </span>
      ) : null}
    </div>
  )
}

/** The description and the error share one cell, so the space does not change when they swap. */
export function Messages({
  description,
  message,
}: {
  description: ReactNode
  message: string | undefined
}) {
  return (
    <div className="ww-field-messages">
      {message ? (
        description ? (
          <div className="ww-field-description" data-replaced="" aria-hidden="true">
            {description}
          </div>
        ) : null
      ) : description ? (
        <Field.Description render={<div />} className="ww-field-description">
          {description}
        </Field.Description>
      ) : null}
      <div className="ww-field-live" aria-live="polite">
        {message ? (
          <Field.Error match className="ww-field-error">
            {message}
          </Field.Error>
        ) : null}
      </div>
    </div>
  )
}

export interface ChoiceAria {
  'aria-labelledby': string
  'aria-describedby'?: string
}

/** A mark with its label and, when there is one, a second line. The whole row presses it. */
export function Choice({
  control,
  label,
  description,
}: {
  control: (aria: ChoiceAria) => ReactNode
  label: ReactNode
  description?: ReactNode
}) {
  const labelId = useId()
  const descriptionId = useId()
  return (
    <Field.Label className="ww-choice">
      {control({
        'aria-labelledby': labelId,
        ...(description ? { 'aria-describedby': descriptionId } : {}),
      })}
      <span className="ww-choice-text">
        <span id={labelId}>{label}</span>
        {description ? (
          <span id={descriptionId} className="ww-choice-description">
            {description}
          </span>
        ) : null}
      </span>
    </Field.Label>
  )
}
