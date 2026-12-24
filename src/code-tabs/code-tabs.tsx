import { type CSSProperties, useState } from 'react'
import { CodeBlock, type CodeBlockProps } from '../code-block'
import { save, useSaved } from '../look/saved'
import { Tabs, type TabsProps } from '../tabs'
import './code-tabs.css'

export interface CodeTab {
  /** Its name, such as `pnpm`. No two in one set may share it. */
  label: string
  code: string
  /** Colours the code, as in `CodeBlock`. */
  lang?: string | undefined
}

export interface CodeTabsProps
  extends Omit<TabsProps, 'items' | 'label' | 'style'>,
    Pick<
      CodeBlockProps,
      'highlight' | 'lineNumbers' | 'copyLabel' | 'copiedLabel' | 'copyFailedLabel'
    > {
  items: readonly CodeTab[]
  style?: CSSProperties | undefined
  /**
   * All with the same name follow one choice: on this page, in other tabs of the browser, and on
   * the next visit. One with a `value` does what you say instead.
   */
  group?: string | undefined
  /** Names the row of tabs for assistive technology. */
  label?: string | undefined
}

/** One snippet in several versions. All have the height of the longest, so nothing moves. */
export function CodeTabs({
  className,
  items,
  group,
  label = 'Versions of this code',
  value,
  defaultValue,
  onValueChange,
  highlight,
  lineNumbers,
  copyLabel,
  copiedLabel,
  copyFailedLabel,
  style,
  ...rest
}: CodeTabsProps) {
  const key = group === undefined || value !== undefined ? undefined : `dotwork-code-${group}`
  const shared = useSaved(key)
  const [own, setOwn] = useState(defaultValue)
  const has = (choice: string | null | undefined) => items.some((item) => item.label === choice)
  /** The button that copies is as wide as its longest label, and has a gap before it. */
  const labels = [copyLabel, copiedLabel, copyFailedLabel]
  const room = Math.max(10, ...labels.map((text) => text?.length ?? 0)) + 3
  // A set without the group's choice keeps its own.
  const current = value ?? [shared, own].find(has) ?? items[0]?.label

  /** The others are there as well, unseen, and give the box its height. */
  const versions = (shown: string) => (
    <div className="dw-code-tabs-versions">
      {items.map(({ label, code, lang }) => (
        <CodeBlock
          key={label}
          className={label === shown ? 'dw-code-tabs-shown' : undefined}
          filename={label}
          code={code}
          language={lang}
          highlight={highlight}
          lineNumbers={lineNumbers}
          copyLabel={copyLabel}
          copiedLabel={copiedLabel}
          copyFailedLabel={copyFailedLabel}
        />
      ))}
    </div>
  )

  return (
    <Tabs
      {...rest}
      className={className ? `dw-code-tabs ${className}` : 'dw-code-tabs'}
      label={label}
      style={{ '--dw-code-tabs-copy': `${room}ch`, ...style } as CSSProperties}
      items={items.map((item) => ({
        value: item.label,
        label: item.label,
        content: versions(item.label),
      }))}
      value={current}
      onValueChange={(next, details) => {
        onValueChange?.(next, details)
        if (details.isCanceled) return
        setOwn(next)
        if (key !== undefined) save(key, next)
      }}
    />
  )
}
