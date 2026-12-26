/** Made by `docs.mjs`. */
declare module 'virtual:dotzy/pages' {
  export interface PageInfo {
    kind: 'component' | 'guide'
    href: string
    title: string
    note: string
    group: string
    /** The version that a component came with. */
    since?: string
    /** What else should find it: the names in it and their props. */
    words: string[]
  }
  export const pages: PageInfo[]
  /** The newest version, once there is one after the first. */
  export const latest: string | null

  export interface PropInfo {
    name: string
    type: string
    required: boolean
    default?: string
    about: string
  }
  export interface ComponentInfo {
    /** Its folder in `src`, and its name for the shadcn command. */
    folder: string
    title: string
    note: string
    code: string
    example: string
    components: { name: string; about: string; props: PropInfo[]; element?: string }[]
    functions: { name: string; about: string; type: string }[]
    types: { name: string; about: string; text: string }[]
  }
  export interface GuideInfo {
    title: string
    note: string
    headings: { id: string; text: string; level: number }[]
  }
  type LoadedComponent = [{ default: import('../site/demo').Demo }, { default: ComponentInfo }]
  export interface LoadedGuide {
    default: import('react').ComponentType<{ components?: object }>
    guide: GuideInfo
  }
  export const loads: Record<string, () => Promise<LoadedComponent | LoadedGuide>>
}
