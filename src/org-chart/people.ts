export interface OrgPerson {
  /** Unique in the list. */
  id: string
  name: string
  /** What the person does. */
  role?: string | undefined
  /** The address of a picture. Without one, or when it fails, the initials are shown. */
  avatar?: string | undefined
  /** Id of the person's manager. Whoever has none stands at the top. */
  manager?: string | null | undefined
}

export interface Member {
  /** Its id, or another one when that is taken. */
  key: string
  person: OrgPerson
  parent: string | null
  /** 0 at the top. */
  level: number
  /** Its place among those with the same manager, from 1. */
  position: number
  siblings: number
  /** Everyone below, not only the next level. */
  below: number
}

export interface Org {
  /** Managers before their people, and each branch in one piece. */
  members: readonly Member[]
  byKey: ReadonlyMap<string, Member>
  /** What is wrong with the list, for a developer. */
  problems: readonly string[]
}

const NAMED = 5
const quoted = (names: readonly string[]) =>
  names
    .slice(0, NAMED)
    .map((name) => `"${name}"`)
    .join(', ') + (names.length > NAMED ? ` and ${names.length - NAMED} more` : '')

/** Makes a tree of any list. What is wrong in it moves a person to the top, and loses nobody. */
export function readPeople(people: readonly OrgPerson[]): Org {
  const problems: string[] = []
  const persons = new Map<string, OrgPerson>()
  for (const person of people) {
    let key = person.id
    if (persons.has(key)) problems.push(`there is more than one ${quoted([key])}`)
    for (let nth = 2; persons.has(key); nth++) key = `${person.id} (${nth})`
    persons.set(key, person)
  }

  const parents = new Map<string, string | null>()
  const tops: string[] = []
  for (const [key, { manager }] of persons) {
    const known = manager != null && persons.has(manager)
    parents.set(key, known ? manager : null)
    if (known) continue
    if (manager == null || manager === '') tops.push(key)
    else problems.push(`the manager of "${key}" is "${manager}", who is not in the list`)
  }
  if (tops.length > 1)
    problems.push(`${tops.length} people have no manager: ${quoted(tops)}. All stand at the top`)

  const place = new Map([...persons.keys()].map((key, i) => [key, i]))
  const settled = new Set<string>()
  for (const start of persons.keys()) {
    const walk = new Set<string>()
    let at: string | null = start
    while (at !== null && !settled.has(at) && !walk.has(at)) {
      walk.add(at)
      at = parents.get(at) ?? null
    }
    if (at !== null && walk.has(at)) {
      const way = [...walk]
      const circle = way.slice(way.indexOf(at))
      // The first in the list goes to the top, so the same list always gives the same tree.
      const first = circle.reduce((a, b) => ((place.get(a) ?? 0) < (place.get(b) ?? 0) ? a : b))
      parents.set(first, null)
      problems.push(`the managers of ${quoted(circle)} go round in a circle`)
    }
    for (const key of walk) settled.add(key)
  }

  const children = new Map<string | null, string[]>()
  for (const [key, parent] of parents) {
    const list = children.get(parent)
    if (list) list.push(key)
    else children.set(parent, [key])
  }
  const members: Member[] = []
  const byKey = new Map<string, Member>()
  // A list of what is still to do, because a deep tree would fill the stack of calls.
  const todo: Omit<Member, 'person' | 'below'>[] = []
  const add = (parent: string | null, level: number) => {
    const keys = children.get(parent) ?? []
    for (const [i, key] of [...keys.entries()].reverse())
      todo.push({ key, parent, level, position: i + 1, siblings: keys.length })
  }
  add(null, 0)
  for (let next = todo.pop(); next; next = todo.pop()) {
    const person = persons.get(next.key)
    if (!person) continue
    const member = { ...next, person, below: 0 }
    members.push(member)
    byKey.set(next.key, member)
    add(next.key, next.level + 1)
  }
  for (const { parent, below } of members.toReversed()) {
    const manager = parent === null ? undefined : byKey.get(parent)
    if (manager) manager.below += below + 1
  }
  return { members, byKey, problems }
}

/** The managers of someone, from the nearest to the top. */
export function managersOf({ byKey }: Org, key: string | null): string[] {
  const way: string[] = []
  let at = key === null ? null : (byKey.get(key)?.parent ?? null)
  while (at !== null) {
    way.push(at)
    at = byKey.get(at)?.parent ?? null
  }
  return way
}

/** Those whose managers are all open. */
export function visibleMembers({ members }: Org, open: ReadonlySet<string>): Member[] {
  const seen = new Set<string>()
  return members.filter(({ key, parent }) => {
    const shown = parent === null || (seen.has(parent) && open.has(parent))
    if (shown) seen.add(key)
    return shown
  })
}
