import type { Demo } from '../../site/demo'
import { CodeTabs } from '.'

const add = [
  { label: 'npm', lang: 'sh', code: 'npm install @0xrnp/dotzy' },
  { label: 'pnpm', lang: 'sh', code: 'pnpm add @0xrnp/dotzy' },
  { label: 'yarn', lang: 'sh', code: 'yarn add @0xrnp/dotzy' },
  { label: 'bun', lang: 'sh', code: 'bun add @0xrnp/dotzy' },
]
const start = [
  { label: 'npm', lang: 'sh', code: 'npm create vite@latest notes\ncd notes\nnpm run dev' },
  { label: 'pnpm', lang: 'sh', code: 'pnpm create vite notes\ncd notes\npnpm dev' },
]
const renew = [
  {
    label: 'TypeScript',
    lang: 'ts',
    code: `/** Asks for more time until the work is done. */
export async function hold(lease: Lease, work: Promise<unknown>) {
  const timer = setInterval(() => lease.renew(30_000), 10_000)
  try {
    await work
  } finally {
    clearInterval(timer)
  }
}`,
  },
  {
    label: 'Python',
    lang: 'python',
    code: `async def hold(lease, work):
    """Asks for more time until the work is done."""
    renewing = asyncio.create_task(lease.keep_renewing(every=10, seconds=30, on_lost=work.cancel))
    try:
        await work
    finally:
        renewing.cancel()`,
  },
]

function CodeTabsDemo() {
  return (
    <div style={{ display: 'grid', gap: 24, width: '100%', minWidth: 0 }}>
      <CodeTabs label="Install" items={add} group="package-manager" />
      <CodeTabs label="Start a project" items={start} group="package-manager" />
      <CodeTabs label="Hold a lease" items={renew} />
    </div>
  )
}

export default {
  title: 'CodeTabs',
  order: 121.2,
  wide: true,
  note: 'Choose pnpm once, and every snippet of that group follows, here and on the next visit. The box keeps its height.',
  code: '<CodeTabs group="package-manager" items={[{ label: "npm", code: "npm install @0xrnp/dotzy", lang: "sh" }]} />',
  Demo: CodeTabsDemo,
} satisfies Demo
