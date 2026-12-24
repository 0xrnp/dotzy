import { Radio } from '@base-ui/react/radio'
import { RadioGroup } from '@base-ui/react/radio-group'
import { type ComponentPropsWithoutRef, useState } from 'react'
import { Icon } from '../look/icon'
import { type Mode, themeNames } from '../look/theme'
import { Popover } from '../popover'
import { SegmentedControl } from '../toggle'
import { Wire } from '../wire'
import type { ThemeChoice } from './saved-theme'
import './theme-picker.css'

export interface ThemePickerOption {
  value: ThemeChoice['theme']
  label: string
}

export interface ThemePickerProps
  extends Omit<
    ComponentPropsWithoutRef<'button'>,
    'className' | 'children' | 'value' | 'defaultValue' | 'type'
  > {
  className?: string | undefined
  value?: ThemeChoice | undefined
  defaultValue?: ThemeChoice | undefined
  /** Called when the picker closes with another choice, unless it was closed with Escape. */
  onValueChange?: ((choice: ThemeChoice) => void) | undefined
  /** What to show while the visitor looks around. `null` when they are done. */
  onPreview?: ((choice: ThemeChoice | null) => void) | undefined
  /** Every built-in theme when left out. */
  themes?: readonly ThemePickerOption[] | undefined
  /** On the button. Also names the list. */
  label?: string | undefined
  modeLabel?: string | undefined
  modeLabels?: Partial<Record<Mode, string>> | undefined
}

const THEMES: readonly ThemePickerOption[] = themeNames.map((value) => ({
  value,
  label: value.replace(/(^|-)(\w)/g, (_, gap, letter) => (gap && ' ') + letter.toUpperCase()),
}))
const MODE_LABELS: Record<Mode, string> = { light: 'Light', dark: 'Dark', system: 'System' }

/** Dots in the colours that tell one theme from another. */
function Sample() {
  return (
    <span className="ww-theme-sample" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  )
}

export function ThemePicker({
  className,
  value,
  defaultValue = { theme: 'ink', mode: 'system' },
  onValueChange,
  onPreview,
  themes = THEMES,
  label = 'Theme',
  modeLabel = 'Light or dark',
  modeLabels,
  ...rest
}: ThemePickerProps) {
  const [own, setOwn] = useState(defaultValue)
  const chosen = value ?? own
  /** What is tried on while the picker is open. */
  const [draft, setDraft] = useState<ThemeChoice | null>(null)
  const { theme, mode } = draft ?? chosen

  const show = (choice: ThemeChoice) => {
    setDraft(choice)
    onPreview?.(choice)
  }
  const close = (keep: boolean) => {
    const changed = draft && (draft.theme !== chosen.theme || draft.mode !== chosen.mode)
    if (keep && changed) {
      setOwn(draft)
      onValueChange?.(draft)
    }
    setDraft(null)
    onPreview?.(null)
  }

  return (
    <Popover
      className="ww-theme-popup"
      aria-label={label}
      align="end"
      open={draft !== null}
      onOpenChange={(open, { reason }) => {
        if (open) setDraft(chosen)
        else close(reason !== 'escape-key')
      }}
      trigger={
        <button
          {...rest}
          type="button"
          className={className ? `ww-theme-button ${className}` : 'ww-theme-button'}
        >
          <Sample />
          {label}
          <Wire className="ww-theme-wire" signal={draft ? 'done' : 'idle'} />
        </button>
      }
    >
      <RadioGroup
        className="ww-theme-list"
        aria-label={label}
        value={theme}
        onValueChange={(next: string) => show({ theme: next, mode })}
        onKeyDown={(event) => {
          if (event.key === 'Enter') close(true)
        }}
      >
        {themes.map((option) => (
          // Each row has its own theme, so its colours are the real ones, also of an app's theme.
          <Radio.Root
            key={option.value}
            value={option.value}
            nativeButton
            render={<button type="button" />}
            className="ww-theme-option"
            data-ww-theme={option.value}
            data-ww-mode={mode}
          >
            <span className="ww-theme-name">{option.label}</span>
            <Radio.Indicator className="ww-theme-mark" aria-hidden="true">
              <Icon name="check" />
            </Radio.Indicator>
            <Sample />
          </Radio.Root>
        ))}
      </RadioGroup>
      <SegmentedControl
        className="ww-theme-mode"
        label={modeLabel}
        options={(['light', 'dark', 'system'] satisfies Mode[]).map((value) => ({
          value,
          label: modeLabels?.[value] ?? MODE_LABELS[value],
        }))}
        value={mode}
        onValueChange={(next) => show({ theme, mode: next })}
      />
    </Popover>
  )
}
