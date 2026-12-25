import type { Demo } from '../../site/demo'
import { InlineEdit } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let tries = 0
/** The first try finds no connection. */
async function save() {
  await wait(1100)
  if (tries++ === 0) throw new Error('No connection')
}
const short = (text: string) => (text.length > 40 ? 'Keep it under 40 letters.' : undefined)

const InlineEditDemo = () => (
  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, width: '100%' }}>
    <InlineEdit
      label="title of the recipe"
      headingLevel={3}
      style={{ fontSize: '1.5em', fontWeight: 700 }}
      defaultValue="Rye bread for a slow Sunday"
      required
      check={short}
    />
    <InlineEdit
      label="in one sentence"
      defaultValue="Two days of waiting, ten minutes of work, and a crust that sings when it comes out of the oven."
      description="The first time it cannot be saved. Your text stays."
      onSave={save}
      onSaveError={() => {}}
    />
    <InlineEdit label="where it comes from" placeholder="nobody knows yet" />
    <InlineEdit label="kitchen" defaultValue="Oven no. 2" disabled />
  </div>
)

export default {
  title: 'Inline edit',
  order: 52.5,
  note: 'Text that turns into a field where it stands. Enter saves, Escape goes back.',
  code: '<InlineEdit label="title" value={title} onValueChange={setTitle} onSave={save} />',
  Demo: InlineEditDemo,
} satisfies Demo
