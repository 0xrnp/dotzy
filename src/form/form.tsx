import type { ReactNode } from 'react'
import type { FormErrors } from './problems'
import { type FormWork, useForm } from './use-form'

export interface FormProps extends FormWork {
  className?: string | undefined
  /** The fields. As a function it gets what is wrong by field name, for the `error` of each. */
  children?: ReactNode | ((errors: FormErrors) => ReactNode)
}

export function Form({ children, className, actions, ...work }: FormProps) {
  const { formProps, errors, summary, failure, button } = useForm(work)
  return (
    <form {...formProps} className={className ? `dw-form ${className}` : 'dw-form'}>
      {summary}
      {typeof children === 'function' ? children(errors) : children}
      <div className="dw-form-end">
        {failure}
        {button}
        {actions}
      </div>
    </form>
  )
}
