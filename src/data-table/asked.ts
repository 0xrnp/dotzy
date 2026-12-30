import {
  askedType,
  type Filter,
  type FilterField,
  isGroup,
  type LooseRule,
  needsValue,
  readFilter,
} from '../filter-builder/filter'

/**
 * What a filter asks, as one text, which is empty when it asks nothing. Two filters that ask the
 * same have the same text, also while someone adds a rule that is not finished.
 */
export function askedBy(
  filter: Filter | null | undefined,
  fields: readonly FilterField[] | undefined,
): string {
  const say = (rule: LooseRule) => {
    const type = askedType(rule, fields)
    const { field, operator, value } = rule
    return type ? [[type, field, operator, needsValue(operator) ? value : null]] : []
  }
  const { match, rules } = readFilter(filter)
  const said = rules.flatMap((item): unknown[] => {
    if (!isGroup(item)) return say(item)
    const inside = item.rules.flatMap(say)
    return inside.length > 0 ? [{ match: item.match, inside }] : []
  })
  return said.length > 0 ? JSON.stringify({ match, said }) : ''
}
