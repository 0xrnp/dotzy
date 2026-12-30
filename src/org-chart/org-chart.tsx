import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Avatar } from '../avatar'
import { inDevelopment } from '../look/dev'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { Diagram, type DiagramLink } from '../picture/diagram'
import type { LinkLook } from '../picture/marks'
import { arrangePeople } from './arrange'
import { type Member, managersOf, type OrgPerson, readPeople, visibleMembers } from './people'
import './org-chart.css'

export interface OrgLabels {
  /** Everyone below a person. `count` is written as the page writes numbers. */
  below: (count: string, number: number) => string
  empty: string
}

export interface OrgChartProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'onSelect' | 'aria-label'> {
  /** Names the chart for assistive technology. */
  label: string
  /**
   * Everyone, in any order. Those with the same manager keep the order of the list. A manager who is
   * not in it, or a circle of managers, is told in development, and moves a person to the top.
   */
  people: readonly OrgPerson[]
  /** Id of the chosen person, when the page keeps it. The way there opens. Null is nobody. */
  selected?: string | null | undefined
  defaultSelected?: string | null | undefined
  /** Called with the person who was chosen. */
  onSelect?: ((id: string, person: OrgPerson) => void) | undefined
  /** The ids of the people whose teams are shown. */
  expanded?: readonly string[] | undefined
  /** The top two levels if left out. */
  defaultExpanded?: readonly string[] | undefined
  onExpandedChange?: ((ids: readonly string[]) => void) | undefined
  labels?: Partial<OrgLabels> | undefined
}

const ENGLISH: OrgLabels = {
  below: (count, number) => `${count} ${number === 1 ? 'person' : 'people'} below`,
  empty: 'Nobody here yet',
}
const REST: LinkLook = { signal: 'idle', strands: 1 }
const LIT: LinkLook = { signal: 'lit', strands: 3 }
/** Levels that are open at first. */
const OPEN = 2
/** A pause this long starts a new word when typing to jump. */
const TYPING_PAUSE = 600

interface CardProps {
  member: Member
  open: boolean | undefined
  selected: boolean
  tabbable: boolean
  below: string
}

// Events are handled by the chart, so an arrow key renders two cards and not hundreds.
const Card = memo(function Card({ member, open, selected, tabbable, below }: CardProps) {
  const { key, person, level, position, siblings } = member
  const { name, role, avatar } = person
  return (
    <div
      role="treeitem"
      className="dz-org-card"
      data-key={key}
      tabIndex={tabbable ? 0 : -1}
      aria-label={[name, role, below].filter(Boolean).join(', ')}
      aria-level={level + 1}
      aria-posinset={position}
      aria-setsize={siblings}
      aria-expanded={open}
      aria-selected={selected}
    >
      <span className="dz-org-person">
        <Avatar name={name} src={avatar} size={36} aria-hidden="true" />
        <span className="dz-org-text">
          <span className="dz-org-name">{name}</span>
          {role ? <span className="dz-org-role">{role}</span> : null}
        </span>
      </span>
      {open === undefined ? null : (
        <span className="dz-org-toggle" data-open={open}>
          <Icon name="down" />
          <span>{below}</span>
        </span>
      )}
    </div>
  )
})

/** Who works with whom. Branches open and close, and the way to the chosen person is lit. */
export function OrgChart({
  label,
  people,
  selected: controlledSelected,
  defaultSelected = null,
  onSelect,
  expanded: controlledExpanded,
  defaultExpanded,
  onExpandedChange,
  labels,
  className,
  onClick,
  onKeyDown,
  onFocus,
  ...rest
}: OrgChartProps) {
  const [ownSelected, setOwnSelected] = useState(defaultSelected)
  // Null until a branch is opened or closed, so people who arrive later are open as well.
  const [ownExpanded, setOwnExpanded] = useState<readonly string[] | null>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const typed = useRef({ text: '', at: 0 })
  const locale = useLocale()
  const words = { ...ENGLISH, ...labels }

  const org = useMemo(() => readPeople(people), [people])
  const selected = controlledSelected === undefined ? ownSelected : controlledSelected
  const way = useMemo(() => managersOf(org, selected), [org, selected])
  const [shownFor, setShownFor] = useState(selected)
  if (shownFor !== selected) {
    setShownFor(selected)
    if (ownExpanded) setOwnExpanded([...new Set([...ownExpanded, ...way])])
  }
  const expanded = useMemo(() => {
    if (controlledExpanded ?? ownExpanded) return new Set(controlledExpanded ?? ownExpanded)
    const usual = org.members
      .filter(({ level, below }) => level < OPEN && below > 0)
      .map(({ key }) => key)
    return new Set([...(defaultExpanded ?? usual), ...way])
  }, [controlledExpanded, ownExpanded, defaultExpanded, org, way])
  const members = useMemo(() => visibleMembers(org, expanded), [org, expanded])
  const lit = useMemo(() => new Set(selected === null ? [] : [selected, ...way]), [selected, way])

  const problems = JSON.stringify(inDevelopment() ? org.problems : [])
  useEffect(() => {
    for (const problem of JSON.parse(problems) as string[]) console.warn(`OrgChart: ${problem}.`)
  }, [problems])

  const shown = new Set(members.map(({ key }) => key))
  const nearest = [selected, ...way].find((key) => key !== null && shown.has(key))
  const tabbable =
    focused !== null && shown.has(focused) ? focused : (nearest ?? members[0]?.key ?? null)
  const count = useMemo(() => new Intl.NumberFormat(locale), [locale])

  const focus = (key: string | null | undefined) => {
    if (key == null) return
    root.current
      ?.querySelector<HTMLElement>(`[role="treeitem"][data-key="${CSS.escape(key)}"]`)
      ?.focus()
  }
  const show = (next: Iterable<string>) => {
    const ids = [...next]
    setOwnExpanded(ids)
    onExpandedChange?.(ids)
  }
  const toggle = ({ key }: Member) =>
    show(expanded.has(key) ? [...expanded].filter((id) => id !== key) : [...expanded, key])
  const choose = ({ key, person }: Member) => {
    setOwnSelected(key)
    onSelect?.(person.id, person)
  }
  const memberOf = (target: EventTarget) => {
    const card = target instanceof Element ? target.closest('[role="treeitem"]') : null
    return org.byKey.get(card?.getAttribute('data-key') ?? '')
  }

  const press = (event: MouseEvent<HTMLDivElement>) => {
    onClick?.(event)
    const member = memberOf(event.target)
    if (!member || event.defaultPrevented) return
    if (event.target instanceof Element && event.target.closest('.dz-org-toggle')) toggle(member)
    else choose(member)
  }

  const jump = (letter: string, from: number) => {
    const now = Date.now()
    const { text, at } = typed.current
    const word = (now - at < TYPING_PAUSE ? text : '') + letter.toLocaleLowerCase()
    typed.current = { text: word, at: now }
    // The same letter again means the next name that starts with it.
    const repeated = [...word].every((one) => one === word[0])
    const wanted = repeated ? (word[0] ?? '') : word
    const start = repeated ? from + 1 : from
    const order = [...members.slice(start), ...members.slice(0, start)]
    focus(order.find(({ person }) => person.name.toLocaleLowerCase().startsWith(wanted))?.key)
  }

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    const member = memberOf(event.target)
    if (!member || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
    const at = members.indexOf(member)
    const open = member.below > 0 && expanded.has(member.key)
    const mirrored = getComputedStyle(event.currentTarget).direction === 'rtl'
    const typing = Date.now() - typed.current.at < TYPING_PAUSE
    switch (event.key) {
      case 'ArrowDown':
        focus(members[at + 1]?.key)
        break
      case 'ArrowUp':
        focus(members[at - 1]?.key)
        break
      case 'Home':
        focus(members[0]?.key)
        break
      case 'End':
        focus(members.at(-1)?.key)
        break
      case mirrored ? 'ArrowLeft' : 'ArrowRight':
        if (open) focus(members[at + 1]?.key)
        else if (member.below > 0) toggle(member)
        break
      case mirrored ? 'ArrowRight' : 'ArrowLeft':
        if (open) toggle(member)
        else focus(member.parent)
        break
      case '*':
        show([
          ...expanded,
          ...members
            .filter(({ key, parent, below }) => {
              return parent === member.parent && below > 0 && !expanded.has(key)
            })
            .map(({ key }) => key),
        ])
        break
      case 'Enter':
        choose(member)
        break
      default:
        if (event.key === ' ' && !typing) choose(member)
        else if (event.key.length === 1) jump(event.key, at)
        else return
    }
    event.preventDefault()
  }

  const links = members.flatMap(({ key, parent }): DiagramLink[] =>
    parent === null ? [] : [{ key, from: parent, to: key, look: lit.has(key) ? LIT : REST }],
  )

  return (
    <div className={className ? `dz-org ${className}` : 'dz-org'}>
      {members.length === 0 ? (
        <p className="dz-org-empty">{words.empty}</p>
      ) : (
        <div
          {...rest}
          ref={root}
          role="tree"
          aria-label={label}
          onClick={press}
          onKeyDown={keyDown}
          onFocus={(event) => {
            onFocus?.(event)
            const member = memberOf(event.target)
            if (member) setFocused(member.key)
          }}
        >
          <Diagram
            label={label}
            spoken
            nodes={members.map((member) => ({
              id: member.key,
              content: (
                <Card
                  member={member}
                  open={member.below > 0 ? expanded.has(member.key) : undefined}
                  selected={member.key === selected}
                  tabbable={member.key === tabbable}
                  below={
                    member.below > 0 ? words.below(count.format(member.below), member.below) : ''
                  }
                />
              ),
            }))}
            links={links}
            place={(sizes, room) =>
              arrangePeople(
                members,
                sizes,
                room,
                lit,
                root.current !== null && getComputedStyle(root.current).direction === 'rtl',
              )
            }
          />
        </div>
      )}
    </div>
  )
}
