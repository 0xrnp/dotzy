import type { Ref } from 'react'

export interface HeldInputProps {
  ref?: Ref<HTMLInputElement> | undefined
  value: string
  name?: string | undefined
  form?: string | undefined
  disabled?: boolean | undefined
  required?: boolean | undefined
  /** Moves the focus to what a person sees. The browser puts it here when the value is missing. */
  onFocus: () => void
}

const ignore = () => {}

/**
 * Holds the value of a control that we draw, so that a form sends it, checks it and hears when it
 * changes. A hidden input would not be checked. Its place on the page is that of its parent.
 */
export const HeldInput = ({ disabled = false, ...rest }: HeldInputProps) => (
  <input
    {...rest}
    className="dz-hidden"
    aria-hidden="true"
    tabIndex={-1}
    autoComplete="off"
    disabled={disabled}
    onChange={ignore}
  />
)
