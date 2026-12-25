import type { SchemaKey, SchemaKind } from './schema-map'

/** Every text the map supplies itself. */
export interface SchemaMapLabels {
  search: string
  /** The tables there are, or that match while `searching`. */
  tables: (count: number, relations: number, searching: boolean) => string
  namesOnly: string
  showColumns: string
  collapse: (table: string) => string
  expand: (table: string) => string
  more: (count: number) => string
  fewer: string
  keys: Record<SchemaKey, string>
  nullable: string
  refersTo: (table: string, column: string) => string
  referredBy: (table: string, column: string) => string
  /** Added to a relation. Many to one is what a reference is, so it is not said. */
  kinds: Record<SchemaKind, string>
  /** Added to a relation that the database itself does not know of. */
  notEnforced: string
  /** Read after the name of a table. */
  relations: (count: number) => string
  empty: string
}

export const labelsIn = (locale: string | undefined): SchemaMapLabels => {
  const count = (n: number, one: string, many: string) =>
    `${n.toLocaleString(locale)} ${n === 1 ? one : many}`
  return {
    search: 'Find a table or column',
    tables: (tables, relations, searching) =>
      searching
        ? tables === 0
          ? 'No table matches'
          : `${count(tables, 'table matches', 'tables match')}. Enter goes to the next`
        : `${count(tables, 'table', 'tables')}, ${count(relations, 'relation', 'relations')}`,
    namesOnly: 'Names only',
    showColumns: 'Show columns',
    collapse: (table) => `Hide the columns of ${table}`,
    expand: (table) => `Show the columns of ${table}`,
    more: (n) => count(n, 'more column', 'more columns'),
    fewer: 'Fewer columns',
    keys: { primary: 'primary key', foreign: 'foreign key', unique: 'unique' },
    nullable: 'can be empty',
    refersTo: (table, column) => `refers to ${table} ${column}`,
    referredBy: (table, column) => `Referred to by ${table} ${column}`,
    kinds: { 'many-to-one': '', 'one-to-one': 'one to one', 'many-to-many': 'many to many' },
    notEnforced: 'not enforced',
    relations: (n) => (n === 0 ? 'No relations.' : `${count(n, 'relation', 'relations')}.`),
    empty: 'No tables yet',
  }
}
