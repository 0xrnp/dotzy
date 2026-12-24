import type { Demo } from '../../site/demo'
import { Separator } from '.'

function SeparatorDemo() {
  return (
    <div style={{ display: 'grid', gap: 16, width: '100%' }}>
      <span>sign in with a password</span>
      <Separator label="or" />
      <span>get a link by mail</span>
      <Separator />
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, height: 72 }}>
        <span>draft</span>
        <Separator orientation="vertical" />
        <span>review</span>
        <Separator orientation="vertical" label="or" />
        <span>publish</span>
      </div>
    </div>
  )
}

export default {
  title: 'Separator',
  order: 78,
  note: 'A plain line, with a word in the middle if you want one.',
  code: '<Separator label="or" />',
  Demo: SeparatorDemo,
} satisfies Demo
