# Setup and theming

## Next.js

`app/site.tsx` is a client component, used by `app/layout.tsx` around `children`,
with `import '@0xrnp/dotzy/styles.css'` in the layout.

```tsx
'use client'
import { Dotzy, savedThemeScript, ThemePicker, useSavedTheme } from '@0xrnp/dotzy'
import type { ReactNode } from 'react'

export function Site({ children }: { children: ReactNode }) {
  const saved = useSavedTheme({ defaults: { theme: 'petrol' } })
  return (
    <Dotzy {...saved.provider} locale="en-IN" style={{ minHeight: '100dvh' }}>
      <script>{savedThemeScript()}</script>
      <ThemePicker {...saved.picker} />
      {children}
    </Dotzy>
  )
}
```

## Theme

- `theme`: `ink`, `petrol`, `iris`, `catppuccin`, `tokyo-night`, `rose-pine`,
  `gruvbox`, `dracula`, `nord`, `everforest`, `kanagawa`, or a name your CSS
  defines with `[data-dz-theme="name"] { ... }`: set all sixteen colours with
  `light-dark()`.
- `mode`: `light`, `dark`, `system`. `motion`: `lively`, `calm`, `off`.
- `colors={{ accent: 'light-dark(#7a3e00, #ffb86b)', done: 'var(--dz-good)' }}`.
- Variables: `--dz-ground`, `raised`, `line`, `ink`, `quiet`, `faint`, `accent`,
  `live`, `busy`, `done`, `good`, `strain`, `hot` (all with the `--dz-` prefix),
  `--dz-font`, `--dz-font-prose`, `--dz-font-code`, `--dz-font-size`,
  `--dz-radius`, `--dz-control`, `--dz-pad`.
- Colour variables set on `:root` do not reach inside the provider. Use `colors`.
- Your CSS wins over the library's: it is in `@layer dotzy`.

## Links with a router

Components with links take `renderLink={(props) => <Link {...props} />}`.
