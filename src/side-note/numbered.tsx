import {
  type ComponentPropsWithoutRef,
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react'
import { Icon } from '../look/icon'
import { useLive } from '../look/use-live'

/** Numbers shared by the marks in a text and the list at its end. Footnotes and references. */
export interface Numbered<Item extends { id: string }> {
  items: readonly Item[]
  /** The places in the text that point at each item, in the order they appeared. */
  uses: ReadonlyMap<string, readonly string[]>
  prefix: string
  register: (id: string, key: string) => () => void
}

export function useNumbered<Item extends { id: string }>(items: readonly Item[]): Numbered<Item> {
  const prefix = useId()
  const [uses, setUses] = useState<ReadonlyMap<string, readonly string[]>>(new Map())
  const register = useCallback((id: string, key: string) => {
    setUses((all) => new Map(all).set(id, [...(all.get(id) ?? []), key]))
    return () =>
      setUses((all) =>
        new Map(all).set(
          id,
          (all.get(id) ?? []).filter((each) => each !== key),
        ),
      )
  }, [])
  return useMemo(() => ({ items, uses, prefix, register }), [items, uses, prefix, register])
}

export const numberedContext = <Item extends { id: string }>() =>
  createContext<Numbered<Item> | null>(null)

const itemId = (prefix: string, id: string) => `${prefix}item-${id}`
const anchorId = (prefix: string, id: string, place: number) =>
  `${prefix}use-${id}${place > 0 ? `-${place + 1}` : ''}`

/** For a mark in the text: its number, its own id, and the id of the entry it points at. */
export function useMarkOf<Item extends { id: string }>(
  context: React.Context<Numbered<Item> | null>,
  id: string,
) {
  const list = use(context)
  const key = useId()
  const register = list?.register
  useEffect(() => register?.(id, key), [register, id, key])
  const index = list?.items.findIndex((item) => item.id === id) ?? -1
  const item = list?.items[index]
  if (!list || !item) return null
  return {
    item,
    number: index + 1,
    anchor: anchorId(list.prefix, id, Math.max(0, list.uses.get(id)?.indexOf(key) ?? 0)),
    target: itemId(list.prefix, id),
  }
}

export interface NumberedListProps<Item extends { id: string }>
  extends Omit<ComponentPropsWithoutRef<'section'>, 'children'> {
  list: Numbered<Item>
  heading: ReactNode
  headingLevel: 2 | 3 | 4
  backLabel: (number: number, place: number) => string
  render: (item: Item) => ReactNode
}

/** The list at the end, with a way back to each place that pointed here. */
export function NumberedList<Item extends { id: string }>({
  list,
  heading,
  headingLevel,
  backLabel,
  render,
  ...rest
}: NumberedListProps<Item>) {
  const live = useLive()
  const Heading = `h${headingLevel}` as const
  if (list.items.length === 0) return null
  return (
    <section {...rest}>
      <Heading>{heading}</Heading>
      <ol>
        {list.items.map((item, i) => {
          // Without scripts the places are not counted, and the first one is certain.
          const places = live ? (list.uses.get(item.id) ?? []) : ['first']
          return (
            <li key={item.id} id={itemId(list.prefix, item.id)} tabIndex={-1}>
              {render(item)}{' '}
              {places.map((key, place) => (
                <a
                  key={key}
                  className="dz-back"
                  href={`#${anchorId(list.prefix, item.id, place)}`}
                  aria-label={backLabel(i + 1, place + 1)}
                >
                  <Icon name="back" />
                  {places.length > 1 ? <sup>{place + 1}</sup> : null}
                </a>
              ))}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
