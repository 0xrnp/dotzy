import type { FilterOperator } from './filter'

/** The names of rules and groups count from 1. */
export interface FilterBuilderLabels {
  operators: Partial<Record<FilterOperator, string>>
  /** Names the choice between `all` and `any`. */
  match: string
  matchInGroup: (group: string) => string
  all: string
  any: string
  /** Names a rule. It is a part of the names of its controls. */
  rule: (number: string) => string
  group: (number: string) => string
  ruleInGroup: (rule: string, group: string) => string
  field: (rule: string) => string
  operator: (rule: string) => string
  value: (rule: string) => string
  addRule: string
  addGroup: string
  addRuleTo: (group: string) => string
  /** Gets the name of a rule or a group. */
  remove: (name: string) => string
  /** Read out when something was removed. Gets the number of those beside it that are left. */
  removed: (name: string, left: string) => string
  empty: string
  emptyGroup: string
  unfinished: string
  /** Under a rule about a field that is not there any more. */
  unknown: string
  choose: string
  pickDate: string
  noMatches: string
  clear: (rule: string) => string
  showOptions: (rule: string) => string
  decrease: (rule: string) => string
  increase: (rule: string) => string
  previousMonth: string
  nextMonth: string
  today: string
  selected: string
}

const OPERATOR_WORDS: Record<FilterOperator, string> = {
  contains: 'contains',
  'not-contains': 'does not contain',
  is: 'is',
  'is-not': 'is not',
  'starts-with': 'starts with',
  'ends-with': 'ends with',
  'more-than': 'is more than',
  'at-least': 'is at least',
  'less-than': 'is less than',
  'at-most': 'is at most',
  on: 'is on',
  before: 'is before',
  after: 'is after',
  yes: 'is yes',
  no: 'is no',
  empty: 'is empty',
  filled: 'is not empty',
}

const ENGLISH: FilterBuilderLabels = {
  operators: OPERATOR_WORDS,
  match: 'What has to be true',
  matchInGroup: (group) => `${group}: what has to be true`,
  all: 'All rules',
  any: 'Any rule',
  rule: (number) => `Rule ${number}`,
  group: (number) => `Group ${number}`,
  ruleInGroup: (rule, group) => `Group ${group}, rule ${rule}`,
  field: (rule) => `${rule}: field`,
  operator: (rule) => `${rule}: condition`,
  value: (rule) => `${rule}: value`,
  addRule: 'Add rule',
  addGroup: 'Add group',
  addRuleTo: (group) => `Add rule to ${group.toLowerCase()}`,
  remove: (name) => `Remove ${name.toLowerCase()}`,
  removed: (name, left) => `${name} removed, ${left} left`,
  empty: 'No rules yet, so nothing is left out.',
  emptyGroup: 'No rules in this group, so it is left out.',
  unfinished: 'Not finished, left out.',
  unknown: 'This field is gone, so the rule is left out.',
  choose: 'Choose one',
  pickDate: 'Pick a date',
  noMatches: 'No matches',
  clear: (rule) => `${rule}: clear`,
  showOptions: (rule) => `${rule}: show options`,
  decrease: (rule) => `${rule}: decrease`,
  increase: (rule) => `${rule}: increase`,
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  today: 'Today',
  selected: 'selected',
}

export type Words = Omit<FilterBuilderLabels, 'operators'> & {
  operators: Record<FilterOperator, string>
}

export const wordsOf = (labels: Partial<FilterBuilderLabels> | undefined): Words => ({
  ...ENGLISH,
  ...labels,
  operators: { ...OPERATOR_WORDS, ...labels?.operators },
})
