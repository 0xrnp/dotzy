import type { Demo } from '../../site/demo'
import { type CodeStep, StepThrough } from '.'

const code = `import type { FileHandle } from 'node:fs/promises'

interface Db {
  log: FileHandle // opened with the 'a+' flag
  data: Map<string, string>
}

export async function put(db: Db, key: string, value: string) {
  const record = JSON.stringify([key, value]) + '\\n'
  await db.log.appendFile(record)
  await db.log.sync()
  db.data.set(key, value)
}

export async function recover(db: Db) {
  const text = await db.log.readFile('utf8')
  const whole = text.slice(0, text.lastIndexOf('\\n') + 1)
  await db.log.truncate(Buffer.byteLength(whole))
  for (const line of whole.split('\\n').slice(0, -1)) {
    const [key, value] = JSON.parse(line)
    db.data.set(key, value)
  }
}
`

const steps: CodeStep[] = [
  {
    lines: [9],
    title: 'Describe the change',
    text: 'put is called with a new balance for one account. The change becomes one line of text.',
    values: { key: 'acct', value: '90', record: '["acct","90"]\n', memory: 'acct=100' },
  },
  {
    lines: [10],
    title: 'Append it to the log',
    text: 'The line is now with the operating system. It may still be only in memory, so a power cut can lose it.',
    values: {
      key: 'acct',
      value: '90',
      record: '["acct","90"]\n',
      memory: 'acct=100',
      onDisk: false,
    },
  },
  {
    lines: [11],
    title: 'Sync before saying yes',
    text: 'sync asks the system to put the file on stable storage. When it returns, the record survives a crash.',
    values: {
      key: 'acct',
      value: '90',
      record: '["acct","90"]\n',
      memory: 'acct=100',
      onDisk: true,
    },
  },
  {
    lines: [12],
    title: 'Only now change the data',
    text: 'The table in memory is updated last. If the process dies before this line, the log still knows.',
    values: {
      key: 'acct',
      value: '90',
      record: '["acct","90"]\n',
      memory: 'acct=90',
      onDisk: true,
    },
    output: 'put resolved',
  },
  {
    lines: [15, 16, 17, 18],
    title: 'After a crash, cut the torn tail',
    text: 'A crash in the middle of an append can leave half a line. It was never confirmed, so it is removed before anything new is appended after it.',
    values: { text: '["acct","90"]\n["acct","7', whole: '["acct","90"]\n' },
  },
  {
    lines: [19, 20, 21],
    title: 'Replay what is whole',
    text: 'Each complete record is applied again, in order. Running this twice gives the same table.',
    values: { text: '["acct","90"]\n["acct","7', whole: '["acct","90"]\n', memory: 'acct=90' },
    output: 'recovered 1 record',
  },
]

function StepThroughDemo() {
  return (
    <div style={{ display: 'grid', gap: 32, width: '100%', minWidth: 0 }}>
      <StepThrough code={code} language="ts" filename="wal.ts" steps={steps} />
      <StepThrough label="Nothing to explain yet" code="SELECT 1;" language="sql" steps={[]} />
    </div>
  )
}

export default {
  title: 'StepThrough',
  order: 120,
  wide: true,
  note: 'Code explained one step at a time, with what the variables hold. Arrow keys move.',
  code: '<StepThrough code={code} language="ts" steps={[{ lines: [2], title, text, values }]} />',
  Demo: StepThroughDemo,
} satisfies Demo
