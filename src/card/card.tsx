import { type HTMLAttributes, type ReactNode, useId } from 'react'
import './card.css'

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, 'title'> {
  title?: ReactNode
  description?: ReactNode
  /** Sits beside the title. */
  action?: ReactNode
  footer?: ReactNode
  as?: 'div' | 'article' | 'section' | 'li' | undefined
  headingLevel?: 2 | 3 | 4 | 5 | 6 | undefined
}

/** It has no press of its own. Put a link or a button inside. */
export function Card({
  title,
  description,
  action,
  footer,
  as: Element = 'div',
  headingLevel = 3,
  children,
  className,
  ...rest
}: CardProps) {
  const id = useId()
  const Heading = `h${headingLevel}` as const
  const named = title && (Element === 'article' || Element === 'section')
  return (
    <Element
      {...(named ? { 'aria-labelledby': id } : {})}
      {...rest}
      className={className ? `ww-card ${className}` : 'ww-card'}
    >
      {title || description || action ? (
        <div className="ww-card-head">
          <div className="ww-card-heading">
            {title ? (
              <Heading id={id} className="ww-card-title">
                {title}
              </Heading>
            ) : null}
            {description ? <div className="ww-card-description">{description}</div> : null}
          </div>
          {action ? <div className="ww-card-action">{action}</div> : null}
        </div>
      ) : null}
      {children ? <div>{children}</div> : null}
      {footer ? <div className="ww-card-footer">{footer}</div> : null}
    </Element>
  )
}
