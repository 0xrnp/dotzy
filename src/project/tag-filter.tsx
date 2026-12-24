import { Toggle } from '@base-ui/react/toggle'
import { ToggleGroup } from '@base-ui/react/toggle-group'
import { Wire } from '../wire'
import './tag-filter.css'

export interface TagFilterProps {
  tags: readonly string[]
  /** `null` is everything. */
  value: string | null
  onValueChange: (tag: string | null) => void
  label: string
  allLabel: string
}

/** A name no tag can have by accident. The group does not press a toggle whose value is empty. */
const ALL = '\u0000all'

/** One tag or all of them. Pressing the chosen tag again also shows everything. */
export function TagFilter({ tags, value, onValueChange, label, allLabel }: TagFilterProps) {
  return (
    <ToggleGroup
      className="ww-tags"
      aria-label={label}
      value={[value ?? ALL]}
      onValueChange={([next = ALL]) => onValueChange(next === ALL ? null : next)}
    >
      {[ALL, ...tags].map((tag) => (
        <Toggle key={tag} value={tag} className="ww-tag">
          {tag === ALL ? allLabel : tag}
          {tag === (value ?? ALL) ? <Wire className="ww-tag-wire" signal="done" /> : null}
        </Toggle>
      ))}
    </ToggleGroup>
  )
}

/** Every tag once, the most used first. */
export function countTags(items: readonly { tags?: readonly string[] | undefined }[]): string[] {
  const counts = new Map<string, number>()
  for (const tag of items.flatMap((item) => [...new Set(item.tags)])) {
    counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([tag]) => tag)
}
