import { Accordion as Base } from '@base-ui/react/accordion'
import { type ComponentProps, type ReactNode, useState } from 'react'
import { Wire } from '../wire'
import './accordion.css'

export interface AccordionItem {
  value: string
  title: ReactNode
  content: ReactNode
  disabled?: boolean | undefined
}

type RootProps = ComponentProps<typeof Base.Root>

export interface AccordionProps
  extends Omit<
    RootProps,
    'className' | 'children' | 'value' | 'defaultValue' | 'onValueChange' | 'orientation'
  > {
  className?: string | undefined
  /** One item is a plain collapsible section. */
  items: readonly AccordionItem[]
  value?: readonly string[] | undefined
  defaultValue?: readonly string[] | undefined
  onValueChange?: ((value: string[], details: Base.Root.ChangeEventDetails) => void) | undefined
  /** Fits the titles into the page's outline. */
  headingLevel?: 2 | 3 | 4 | 5 | 6 | undefined
}

const WIRE = { taper: false, swell: 0.5, every: 60 } as const

export function Accordion({
  items,
  value,
  defaultValue = [],
  onValueChange,
  headingLevel = 3,
  hiddenUntilFound = true,
  className,
  ...rest
}: AccordionProps) {
  const [kept, setKept] = useState<readonly string[]>(defaultValue)
  const open = value ?? kept
  const Heading = `h${headingLevel}` as const

  return (
    <Base.Root
      {...rest}
      className={className ? `ww-accordion ${className}` : 'ww-accordion'}
      hiddenUntilFound={hiddenUntilFound}
      value={[...open]}
      onValueChange={(next: string[], details) => {
        onValueChange?.(next, details)
        if (!details.isCanceled) setKept(next)
      }}
    >
      {items.map((item) => (
        <Base.Item
          key={item.value}
          className="ww-accordion-item"
          value={item.value}
          disabled={item.disabled ?? false}
        >
          <Base.Header className="ww-accordion-header" render={<Heading />}>
            <Base.Trigger className="ww-accordion-trigger">
              <span className="ww-accordion-title">{item.title}</span>
              <span className="ww-accordion-mark" aria-hidden="true" />
            </Base.Trigger>
          </Base.Header>
          <Base.Panel className="ww-accordion-panel">
            <div className="ww-accordion-content">{item.content}</div>
          </Base.Panel>
          <Wire
            className="ww-accordion-wire"
            signal={open.includes(item.value) ? 'done' : 'idle'}
            options={WIRE}
          />
        </Base.Item>
      ))}
    </Base.Root>
  )
}
