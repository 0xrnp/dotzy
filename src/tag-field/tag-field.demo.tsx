import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { TagField } from '.'

const post = (address: string) =>
  /^\S+@\S+\.\S+$/.test(address) ? undefined : 'An address looks like ana@post.example.'

function TagFieldDemo() {
  const [topics, setTopics] = useState<readonly string[]>(['bread', 'slow cooking', 'autumn'])
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, width: '100%' }}>
      <TagField
        label="topics"
        value={topics}
        onValueChange={setTopics}
        max={6}
        description="Enter or a comma adds one. Try to add bread again."
      />
      <TagField
        label="who comes to dinner"
        placeholder="paste a list of addresses"
        check={post}
        inputMode="email"
        required
      />
      <TagField
        label="allergies"
        defaultValue={['walnuts', 'anything that has been near a very ripe banana for a week']}
        error="The kitchen needs to know how bad it is."
      />
      <TagField label="from the publisher" defaultValue={['cookbook', 'paperback']} disabled />
    </div>
  )
}

export default {
  title: 'Tag field',
  order: 52.3,
  note: 'Several short texts. Paste a whole list, and nothing is in it twice.',
  code: '<TagField label="topics" value={topics} onValueChange={setTopics} />',
  Demo: TagFieldDemo,
} satisfies Demo
