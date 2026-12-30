import { isGroup, type LooseFilter, type LooseGroup, type LooseRule } from './filter'

/** Where something is: its place in the filter, and its place in a group there. */
export type Path = readonly [number] | readonly [number, number]
export const nameOf = (path: readonly (number | string)[]) => path.join('.')

type Item = LooseRule | LooseGroup

/** Puts something else in a place, or takes it away with `null`. */
export function put(filter: LooseFilter, path: Path, next: Item | null): LooseFilter {
  const [at, inside] = path
  return {
    ...filter,
    rules: filter.rules.flatMap((item, i): Item[] => {
      if (i !== at) return [item]
      if (inside === undefined) return next ? [next] : []
      if (!isGroup(item)) return [item]
      const rules = item.rules.flatMap((rule, j) =>
        j !== inside ? [rule] : next && !isGroup(next) ? [next] : [],
      )
      return [{ ...item, rules }]
    }),
  }
}

/** Adds something at the end of the filter, or a rule at the end of a group. */
export function add(filter: LooseFilter, group: number | null, next: Item): LooseFilter {
  if (group === null) return { ...filter, rules: [...filter.rules, next] }
  const item = filter.rules[group]
  if (!item || !isGroup(item) || isGroup(next)) return filter
  return put(filter, [group], { ...item, rules: [...item.rules, next] })
}
