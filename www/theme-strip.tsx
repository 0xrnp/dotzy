import { type Mode, SegmentedControl, themeNames, useSavedTheme } from '../src'
import { Link } from './router'

const MODES = (['light', 'dark', 'system'] satisfies Mode[]).map((value) => ({
  value,
  label: value,
}))
/** The colours of a theme that are seen most. */
const SWATCHES = ['accent', 'function', 'string', 'type', 'number'] as const

/** Every scheme in its own colours. Pressing one changes the whole site and is remembered. */
export function ThemeStrip() {
  const { theme: chosen, mode, save } = useSavedTheme()
  return (
    <div className="www-strip">
      <SegmentedControl
        label="Light or dark"
        options={MODES}
        value={mode}
        onValueChange={(next) => save({ mode: next })}
      />
      <ul>
        {themeNames.map((theme) => (
          <li key={theme}>
            <button
              type="button"
              className="www-theme"
              aria-pressed={theme === chosen}
              data-dz-theme={theme}
              data-dz-mode={mode}
              suppressHydrationWarning
              onClick={() => save({ theme })}
            >
              {theme.replace('-', ' ')}
              <span className="www-swatches" aria-hidden="true">
                {SWATCHES.map((name) => (
                  <i key={name} style={{ background: `var(--dz-${name})` }} />
                ))}
              </span>
            </button>
          </li>
        ))}
        <li>
          <Link href="/guides/theming" className="www-theme">
            Your own
            <span className="www-swatches" aria-hidden="true">
              {SWATCHES.map((name) => (
                <i key={name} style={{ background: 'var(--dz-faint)' }} />
              ))}
            </span>
          </Link>
        </li>
      </ul>
    </div>
  )
}
