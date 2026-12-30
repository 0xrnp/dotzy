import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import { useHeld } from '../field/parts'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { SegmentedControl } from '../toggle'
import { Wire } from '../wire'
import { add, nameOf, type Path, put } from './edits'
import {
  askedType,
  type Filter,
  type FilterField,
  isGroup,
  type LooseFilter,
  type LooseGroup,
  type LooseRule,
  readFilter,
} from './filter'
import { type FilterBuilderLabels, wordsOf } from './labels'
import { firstRule, Rule } from './rule'
import './filter-builder.css'

export type { FilterBuilderLabels }

export interface FilterBuilderProps<F extends FilterField = FilterField>
  extends Omit<ComponentPropsWithoutRef<'fieldset'>, 'children' | 'defaultValue' | 'onChange'> {
  /** What is filtered. Shown above the rules. */
  label: ReactNode
  /**
   * What can be asked about: a `key`, a `label` and a `type`, which are `text`, `number`, `date`,
   * `boolean`, or `choice` with its `options`. Written `as const`, they also check the names,
   * operators and values in a `Filter<(typeof fields)[number]>`.
   */
  fields: readonly F[]
  /** The rules, when the page keeps them. Give it to `matchesFilter` with each row. */
  value?: Filter<NoInfer<F>> | undefined
  defaultValue?: Filter<NoInfer<F>> | undefined
  /** Called with the whole new filter, also while a rule in it is not finished. */
  onValueChange?: ((value: Filter<F>) => void) | undefined
  /** How numbers and dates are written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
  labels?: Partial<FilterBuilderLabels> | undefined
}

const NOTHING = { match: 'all', rules: [] } as const
/** As in a `WireGraph`: three strands are needed, and of two one is enough. */
const STRANDS = { all: 3, any: 2 } as const

/** Rules that people put together, such as "status is failed and age is more than 3 days". */
export function FilterBuilder<const F extends FilterField>({
  label,
  fields,
  value,
  defaultValue = NOTHING,
  onValueChange,
  locale: own,
  labels,
  className,
  ...rest
}: FilterBuilderProps<F>) {
  const words = wordsOf(labels)
  const locale = useLocale(own)
  const count = new Intl.NumberFormat(locale)
  const [held, setHeld, ref] = useHeld<Filter<F>>(value, defaultValue)
  const filter = readFilter(held)
  const id = useId()
  const root = useRef<HTMLFieldSetElement>(null)
  /** What takes the focus once it is there. */
  const goal = useRef<string | null>(null)
  const [news, setNews] = useState('')

  // After every render, because the page may keep the filter and give it back later.
  useEffect(() => {
    if (goal.current === null) return
    const place = root.current?.querySelector(`[data-place="${goal.current}"]`)
    if (!place) return
    goal.current = null
    // Of a choice only the chosen part can have the focus.
    const chosen = place.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
    ;(chosen ?? place.querySelector<HTMLElement>('button, input'))?.focus()
  })

  const change = (next: LooseFilter, focus: string | null = null) => {
    goal.current = focus
    // Every rule in it was made from `fields`, or was there before.
    const filter = next as unknown as Filter<F>
    setHeld(filter)
    onValueChange?.(filter)
  }
  const [first] = fields
  const addRule = (group: number | null, size: number) => {
    if (!first) return
    setNews('')
    change(add(filter, group, firstRule(first)), nameOf(group === null ? [size] : [group, size]))
  }
  const remove = (path: Path, name: string, size: number) => {
    // To what takes its place, or to the one before, or to the button that adds one.
    const at = Math.min(path.at(-1) ?? 0, size - 2)
    const around = path.slice(0, -1)
    setNews(words.removed(name, count.format(size - 1)))
    change(put(filter, path, null), nameOf([...around, at < 0 ? 'add' : at]))
  }

  const nameAt = ([at, inside]: Path) =>
    inside === undefined
      ? words.rule(count.format(at + 1))
      : words.ruleInGroup(count.format(inside + 1), count.format(at + 1))

  const match = (
    group: LooseFilter | LooseGroup,
    name: string,
    set: (m: 'all' | 'any') => void,
  ) => (
    <SegmentedControl
      className="dz-filter-match"
      label={<span className="dz-hidden">{name}</span>}
      options={[
        { value: 'all', label: words.all },
        { value: 'any', label: words.any },
      ]}
      value={group.match}
      onValueChange={set}
    />
  )
  const line = (path: Path, strands: 2 | 3, counts: boolean, content: ReactNode) => (
    <li key={nameOf(path)} data-place={nameOf(path)}>
      <span className="dz-filter-trunk" aria-hidden="true">
        <Wire options={{ strands, taper: false, swell: 0 }} />
      </span>
      <Wire
        className="dz-filter-branch"
        signal={counts ? 'idle' : 'open'}
        options={{ strands, taper: false, swell: 0, gap: 3, sag: 4 }}
      />
      <div className="dz-filter-content">{content}</div>
    </li>
  )
  const ruleLine = (rule: LooseRule, path: Path, strands: 2 | 3, size: number) => {
    const name = nameAt(path)
    return line(
      path,
      strands,
      askedType(rule, fields) !== null,
      <Rule
        name={name}
        rule={rule}
        fields={fields}
        words={words}
        locale={own}
        onChange={(next) => change(put(filter, path, next))}
        onRemove={() => remove(path, name, size)}
      />,
    )
  }
  const groupLine = (group: LooseGroup, at: number) => {
    const name = words.group(count.format(at + 1))
    const size = group.rules.length
    return line(
      [at],
      STRANDS[filter.match],
      group.rules.some((rule) => askedType(rule, fields)),
      <fieldset className="dz-filter-group" aria-label={name}>
        <div className="dz-filter-head">
          {match(group, words.matchInGroup(name), (match) =>
            change(put(filter, [at], { ...group, match })),
          )}
          <Button
            className="dz-filter-remove"
            variant="quiet"
            aria-label={words.remove(name)}
            onClick={() => remove([at], name, filter.rules.length)}
          >
            <Icon name="close" />
          </Button>
        </div>
        {size > 0 ? (
          <ol>
            {group.rules.map((rule, i) => ruleLine(rule, [at, i], STRANDS[group.match], size))}
          </ol>
        ) : (
          <p className="dz-filter-empty">{words.emptyGroup}</p>
        )}
        <div className="dz-filter-actions" data-place={`${at}.add`}>
          <Button
            variant="quiet"
            size="small"
            aria-label={words.addRuleTo(name)}
            disabled={!first}
            onClick={() => addRule(at, size)}
          >
            {words.addRule}
          </Button>
        </div>
      </fieldset>,
    )
  }

  const size = filter.rules.length
  return (
    <fieldset
      {...rest}
      ref={root}
      className={className ? `dz-filter ${className}` : 'dz-filter'}
      aria-labelledby={id}
    >
      <div ref={ref} className="dz-filter-head">
        <span id={id} className="dz-filter-label">
          {label}
        </span>
        {match(filter, words.match, (match) => change({ ...filter, match }))}
      </div>
      {size > 0 ? (
        <ol>
          {filter.rules.map((item, i) =>
            isGroup(item) ? groupLine(item, i) : ruleLine(item, [i], STRANDS[filter.match], size),
          )}
        </ol>
      ) : (
        <p className="dz-filter-empty">{words.empty}</p>
      )}
      <div className="dz-filter-actions" data-place="add">
        <Button variant="quiet" size="small" disabled={!first} onClick={() => addRule(null, size)}>
          {words.addRule}
        </Button>
        <Button
          variant="quiet"
          size="small"
          disabled={!first}
          onClick={() => {
            if (!first) return
            setNews('')
            // Another way to match than around it, or it would say nothing new.
            const match = filter.match === 'all' ? 'any' : 'all'
            change(add(filter, null, { match, rules: [firstRule(first)] }), nameOf([size, 0]))
          }}
        >
          {words.addGroup}
        </Button>
      </div>
      <span role="status" className="dz-hidden">
        {news}
      </span>
    </fieldset>
  )
}
