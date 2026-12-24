import type { ComponentType } from 'react'

/** Default export of every `src/<component>/<component>.demo.tsx`. The site finds them itself. */
export interface Demo {
  title: string
  /** Position on the page. Leave gaps of 10 between groups. */
  order: number
  note: string
  code: string
  /** Takes the full width instead of one column. */
  wide?: boolean
  Demo: ComponentType
}
