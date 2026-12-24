import type { Demo } from '../../site/demo'
import { CodeBlock } from '../code-block'
import { scene } from '../gallery/scene'
import { BeforeAfter } from '.'

const place = { width: 1200, height: 640, sun: [0.7, 0.3], seed: 1.4 } as const
const night = scene({ ...place, sky: '#10131f', light: '#f1e3c4', land: '#7f8fc7' })
const day = scene({ ...place, sky: '#e9e4d6', light: '#c9853c', land: '#4e6f63' })

const loop = `const names = []
for (const id of ids) names.push((await users.load(id)).name) // one by one
return names.sort((a, b) => a.localeCompare(b))`
const together = `const found = await users.loadAll(ids) // one question to the database
const names = found.map((user) => user.name).filter(Boolean)
return names.sort(new Intl.Collator(reader.locale).compare)`

export default {
  title: 'BeforeAfter',
  order: 122.1,
  wide: true,
  note: 'Drag the edge, or tab to it and use the arrow keys. It holds pictures, and anything else of the same size.',
  code: '<BeforeAfter before={<img … />} after={<img … />} />',
  Demo: () => (
    <div style={{ display: 'grid', gap: 28, width: '100%', minWidth: 0, maxWidth: '48rem' }}>
      <BeforeAfter
        beforeLabel="At night"
        afterLabel="By day"
        label="Edge between night and day"
        before={<img src={night} alt="Hills under a full moon" width={1200} height={640} />}
        after={<img src={day} alt="The same hills in the sun" width={1200} height={640} />}
      />
      <BeforeAfter
        beforeLabel="One by one"
        afterLabel="All at once"
        label="Edge between the two versions"
        defaultValue={40}
        before={<CodeBlock filename="names.ts" language="ts" code={loop} />}
        after={<CodeBlock filename="names.ts" language="ts" code={together} />}
      />
    </div>
  ),
} satisfies Demo
