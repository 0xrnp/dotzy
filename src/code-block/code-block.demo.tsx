import type { Demo } from '../../site/demo'
import { CodeBlock, type CodeToken } from '.'

/** A few lines are enough for a demo. An app would pass Shiki, Prism or its own. */
function highlight(code: string): CodeToken[] {
  const kinds: [string, RegExp][] = [
    ['comment', /\/\/[^\n]*|\/\*[\s\S]*?\*\//y],
    ['string', /'[^'\n]*'/y],
    ['keyword', /\b(?:import|from|export|async|await|function|const|return|if|throw|new)\b/y],
    ['punctuation', /[{}()[\];,.]+/y],
    ['plain', /[\w$]+|[^\w$]/y],
  ]
  const tokens: CodeToken[] = []
  for (let at = 0; at < code.length; ) {
    for (const [kind, pattern] of kinds) {
      pattern.lastIndex = at
      const text = pattern.exec(code)?.[0]
      if (!text) continue
      tokens.push({ kind, text })
      at += text.length
      break
    }
  }
  return tokens
}

const load = `import { retry } from './retry'

/* The status service drops about one
   request in fifty, so one retry is enough. */
export async function loadServices(signal: AbortSignal) {
  const answer = await retry(() => fetch('/api/services?include=status,errors,region,owner&limit=200', { signal }), 1)
  if (!answer.ok) throw new Error('The status service did not answer')

  return answer.json()
}
`

const change = ` export async function save(draft: Draft) {
-  await fetch('/api/drafts', { method: 'POST', body: JSON.stringify(draft) })
-  return true
+  const answer = await fetch('/api/drafts', { method: 'POST', body: JSON.stringify(draft) })
+  if (!answer.ok) throw new Error('Could not save')
+  return answer.json()
 }
`

function CodeBlockDemo() {
  return (
    <div style={{ display: 'grid', gap: 24, width: '100%', minWidth: 0 }}>
      <CodeBlock
        filename="src/load-services.ts"
        language="ts"
        code={load}
        highlight={highlight}
        lineNumbers
        highlightLines={[7]}
      />
      <CodeBlock
        filename="src/save.ts"
        language="ts"
        code={change}
        highlight={highlight}
        diff
        lineNumbers
      />
      <CodeBlock language="sh" code="pnpm add @0xrnp/dotzy" />
    </div>
  )
}

export default {
  title: 'CodeBlock',
  order: 92,
  wide: true,
  note: 'Bring your own highlighter. Numbers and signs are never copied with the code.',
  code: '<CodeBlock filename="save.ts" code={code} highlight={highlight} lineNumbers />',
  Demo: CodeBlockDemo,
} satisfies Demo
