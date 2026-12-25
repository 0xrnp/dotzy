import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { type SchemaColumn, SchemaMap, type SchemaRelation, type SchemaTable } from '.'

/** One line per column: name, type, and what else there is to say. */
function columns(...lines: string[]): SchemaColumn[] {
  return lines.map((line) => {
    const [name = '', type = '', mark] = line.split(' ')
    const key = ({ pk: 'primary', fk: 'foreign', uq: 'unique' } as const)[mark ?? '']
    return { name, type: type.replace('?', ''), key, nullable: type.endsWith('?') }
  })
}

const LIBRARY: SchemaTable[] = [
  {
    name: 'authors',
    group: 'Catalogue',
    columns: columns('id uuid pk', 'name text', 'born date?', 'country text?'),
  },
  {
    name: 'work_authors',
    group: 'Catalogue',
    columns: columns('work_id uuid fk', 'author_id uuid fk', 'role text'),
  },
  {
    name: 'works',
    group: 'Catalogue',
    note: 'A book, whichever printing',
    columns: columns('id uuid pk', 'title text', 'language text', 'first_year int?'),
  },
  {
    name: 'editions',
    group: 'Catalogue',
    columns: columns('id uuid pk', 'work_id uuid fk', 'isbn text uq', 'publisher text', 'year int'),
  },
  {
    name: 'copies',
    group: 'Catalogue',
    note: 'One book on a shelf',
    columns: columns('id uuid pk', 'edition_id uuid fk', 'shelf_id uuid? fk', 'barcode text uq'),
  },
  {
    name: 'branches',
    group: 'Places',
    columns: columns('id uuid pk', 'name text', 'city text', 'opens_at time'),
  },
  {
    name: 'shelves',
    group: 'Places',
    columns: columns('id uuid pk', 'branch_id uuid fk', 'code text'),
  },
  {
    name: 'staff',
    group: 'Places',
    columns: columns('id uuid pk', 'branch_id uuid fk', 'name text', 'email text uq'),
  },
  {
    name: 'members',
    group: 'Lending',
    columns: columns(
      'id uuid pk',
      'home_branch_id uuid? fk',
      'name text',
      'email text uq',
      'phone text?',
      'street text?',
      'postcode text?',
      'city text?',
      'language text',
      'newsletter bool',
      'joined_at date',
      'left_at date?',
    ),
  },
  {
    name: 'cards',
    group: 'Lending',
    columns: columns('id uuid pk', 'member_id uuid fk', 'number text uq', 'blocked_at date?'),
  },
  {
    name: 'loans',
    group: 'Lending',
    note: 'One copy, taken home once',
    columns: columns(
      'id uuid pk',
      'copy_id uuid fk',
      'card_id uuid fk',
      'staff_id uuid? fk',
      'due_at date',
      'returned_at date?',
    ),
  },
  {
    name: 'holds',
    group: 'Lending',
    columns: columns(
      'id uuid pk',
      'member_id uuid fk',
      'edition_id uuid fk',
      'branch_id uuid fk',
      'placed_at date',
    ),
  },
  {
    name: 'fines',
    group: 'Lending',
    columns: columns('id uuid pk', 'loan_id uuid uq', 'amount numeric', 'reason text'),
  },
  {
    name: 'payments',
    group: 'Lending',
    columns: columns('id uuid pk', 'fine_id uuid fk', 'amount numeric', 'paid_at date'),
  },
]

/** `loans.copy_id > copies.id`, and with `~` when no foreign key says so. */
const RELATIONS: SchemaRelation[] = `
  work_authors.work_id > works.id
  work_authors.author_id > authors.id
  editions.work_id > works.id
  copies.edition_id > editions.id
  copies.shelf_id > shelves.id
  shelves.branch_id > branches.id
  staff.branch_id > branches.id
  members.home_branch_id > branches.id
  cards.member_id > members.id
  loans.copy_id > copies.id
  loans.card_id > cards.id
  loans.staff_id ~ staff.id
  holds.member_id > members.id
  holds.edition_id > editions.id
  holds.branch_id > branches.id
  fines.loan_id > loans.id
  payments.fine_id > fines.id`
  .trim()
  .split('\n')
  .map((line) => {
    const [from = '', way, to = ''] = line.trim().split(' ')
    const [table = '', column = ''] = from.split('.')
    const [other = '', key = ''] = to.split('.')
    return { from: [table, column], to: [other, key], enforced: way === '>' }
  })

const AREAS = ['Accounts', 'Billing', 'Stock', 'Shipping', 'Support', 'Reports']
const THINGS =
  'user team role plan invoice item order parcel route ticket note event file tag'.split(' ')

/** A schema of any size, the same one every time. */
export function largeSchema(count: number, wanted: number) {
  let seed = 7
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  const tables = Array.from({ length: count }, (_, i): SchemaTable => {
    const area = AREAS[i % AREAS.length] ?? ''
    const thing = THINGS[Math.floor(i / AREAS.length) % THINGS.length] ?? ''
    const round = Math.floor(i / AREAS.length / THINGS.length)
    return {
      name: `${area.toLowerCase()}_${thing}s${round ? `_${round + 1}` : ''}`,
      group: area,
      columns: columns('id uuid pk', 'name text', 'created_at date', 'state text?').slice(
        0,
        2 + Math.floor(next() * 3),
      ),
    }
  })
  const relations: SchemaRelation[] = []
  const known = new Set<string>()
  for (let i = 0; relations.length < wanted && i < wanted * 20; i++) {
    const from = tables[1 + Math.floor(next() * (count - 1))]
    if (!from) continue
    const before = tables.slice(0, tables.indexOf(from))
    // Most stay in their own area, and lead to a few tables that many need.
    const near = next() < 0.75 ? before.filter(({ group }) => group === from.group) : before
    const to = near[Math.floor(next() ** 2 * near.length)]
    if (!to || known.has(`${from.name} ${to.name}`)) continue
    known.add(`${from.name} ${to.name}`)
    const column = `${to.name}_id`
    from.columns = [...from.columns, { name: column, type: 'uuid', key: 'foreign' }]
    relations.push({ from: [from.name, column], to: [to.name, 'id'] })
  }
  return { tables, relations }
}

const LARGE = largeSchema(80, 150)

function SchemaMapDemo() {
  const [large, setLarge] = useState(false)
  return (
    <>
      {large ? (
        <SchemaMap key="large" label="A larger database" {...LARGE} />
      ) : (
        <SchemaMap key="library" label="A library" tables={LIBRARY} relations={RELATIONS} />
      )}
      <Button variant="quiet" onClick={() => setLarge(!large)}>
        {large ? 'back to the library' : 'try 80 tables'}
      </Button>
    </>
  )
}

export default {
  title: 'SchemaMap',
  order: 119,
  note: 'The tables of a database, wired from each foreign key to the column it points at. Point at a table to see what it is connected to, and press it to keep that lit.',
  code: `<SchemaMap
  label="Library"
  tables={[{ name: 'loans', group: 'Lending', columns: [{ name: 'copy_id', type: 'uuid', key: 'foreign' }] }, …]}
  relations={[{ from: ['loans', 'copy_id'], to: ['copies', 'id'] }]}
/>`,
  wide: true,
  Demo: SchemaMapDemo,
} satisfies Demo
