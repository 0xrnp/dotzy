# Setup and theming

## Next.js

`app/site.tsx` is a client component, used by `app/layout.tsx` around `children`,
with `import 'dotwork/styles.css'` in the layout.

```tsx
'use client'
import { Dotwork, savedThemeScript, ThemePicker, useSavedTheme } from 'dotwork'
import type { ReactNode } from 'react'

export function Site({ children }: { children: ReactNode }) {
  const saved = useSavedTheme({ defaults: { theme: 'petrol' } })
  return (
    <Dotwork {...saved.provider} locale="en-IN" style={{ minHeight: '100dvh' }}>
      <script>{savedThemeScript()}</script>
      <ThemePicker {...saved.picker} />
      {children}
    </Dotwork>
  )
}
```

## Theme

- `theme`: `ink`, `petrol`, `iris`, `catppuccin`, `tokyo-night`, `rose-pine`,
  `gruvbox`, `dracula`, `nord`, `everforest`, `kanagawa`, or a name your CSS
  defines with `[data-dw-theme="name"] { ... }`: set all sixteen colours with
  `light-dark()`.
- `mode`: `light`, `dark`, `system`. `motion`: `lively`, `calm`, `off`.
- `colors={{ accent: 'light-dark(#7a3e00, #ffb86b)', done: 'var(--dw-good)' }}`.
- Variables: `--dw-ground`, `raised`, `line`, `ink`, `quiet`, `faint`, `accent`,
  `live`, `busy`, `done`, `good`, `strain`, `hot` (all with the `--dw-` prefix),
  `--dw-font`, `--dw-font-prose`, `--dw-font-code`, `--dw-font-size`,
  `--dw-radius`, `--dw-control`, `--dw-pad`.
- Colour variables set on `:root` do not reach inside the provider. Use `colors`.
- Your CSS wins over the library's: it is in `@layer dotwork`.

## Links with a router

Components with links take `renderLink={(props) => <Link {...props} />}`.
