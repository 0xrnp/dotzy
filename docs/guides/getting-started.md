---

title: Getting started
description: Add Dotwork to a Vite or Next.js app and draw your first screen.
order: 1
---

# Getting started

Dotwork needs React 19. Install the `dotwork` package, import its styles once and
put `<Dotwork>` around the page, once.

The look uses the font Recursive, which does not come with the package. Load it
with all its axes, or set `--dw-font` to a font of your own.

```html
<link
  rel="stylesheet"
  href="https://fonts.googleapis.com/css2?family=Recursive:slnt,wght,CASL,CRSV,MONO@-15..0,300..1000,0..1,0..1,0..1&display=swap"
/>
```

## Vite

`src/main.tsx`:

```tsx
import { Button, Card, Dotwork, Field } from 'dotwork'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'dotwork/styles.css'

function App() {
  return (
    <Dotwork theme="ink" mode="system" style={{ minHeight: '100dvh' }}>
      <main style={{ maxWidth: 480, margin: '0 auto', padding: '48px 16px' }}>
        <Card title="New note" description="It stays on this page.">
          <Field label="title" name="title" />
          <Button run={() => new Promise((done) => setTimeout(done, 800))}>save note</Button>
        </Card>
      </main>
    </Dotwork>
  )
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
```

Dotwork changes nothing outside its own components, so two things are yours. Add
`body { margin: 0 }` to your CSS, because browsers put a margin around the page.
And give the provider `minHeight: '100dvh'`, or a short page in a dark theme ends
in white.

## Next.js

Components work in server components as they are. Put the provider in a client
component of your own, so that a visitor's theme can be saved.

`app/site.tsx`:

```tsx
'use client'
import { Dotwork, savedThemeScript, useSavedTheme } from 'dotwork'
import type { ReactNode } from 'react'

export function Site({ children }: { children: ReactNode }) {
  const saved = useSavedTheme({ defaults: { theme: 'petrol' } })
  return (
    <Dotwork {...saved.provider} style={{ minHeight: '100dvh' }}>
      <script>{savedThemeScript()}</script>
      {children}
    </Dotwork>
  )
}
```

In `app/layout.tsx`, import `dotwork/styles.css` and wrap `children` in `<Site>`.
The script puts the saved theme on the page before the first paint.

A prop that is a function, such as `run` or `onSubmit`, can only be given from a
client component.

## Load less

Every component is in the one import, and what you do not use is left out of the
build. For styles, `dotwork/styles.css` has everything. To load less, take
`dotwork/base.css` and one file for each component you use, such as
`dotwork/button.css`.

## Where the props are

Every component has a page with its props, types and a whole example:
`node_modules/dotwork/dist/docs/<folder>.md`. `dist/llms.txt` lists them all.
