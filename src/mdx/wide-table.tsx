import type { ComponentPropsWithoutRef } from 'react'
import { useOverflows } from '../table/table'

/** Scrolls by itself, and with the keyboard when it does. */
export function WideTable(props: ComponentPropsWithoutRef<'table'>) {
  const [box, scrolls] = useOverflows<HTMLDivElement>()
  return (
    <div ref={box} className="dz-mdx-table" {...(scrolls ? { tabIndex: 0 } : {})}>
      <table {...props} />
    </div>
  )
}
