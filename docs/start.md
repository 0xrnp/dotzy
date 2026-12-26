# Dotzy

React components drawn with dots. A dotted wire runs under everything you can
use and between everything that is connected, and it says what is going on: it
flows when things work, runs while they load, frays under strain and breaks when
they fail.

## Set up

It needs React 19.

```tsx
import { Button, Dotzy } from '@0xrnp/dotzy'
import '@0xrnp/dotzy/styles.css'

/** Your own work. The button stays busy until it ends. */
async function save() {
  await new Promise((done) => setTimeout(done, 1500))
}

export default function App() {
  return (
    <Dotzy theme="ink" mode="system">
      <Button run={save}>save changes</Button>
    </Dotzy>
  )
}
```

`<Dotzy>` goes around the page, once. It gives everything in it the theme.
Popups and messages need it too.

The look uses the font Recursive, which does not come with the package. Load it
with all its axes, or set `--dz-font` to a font of your own:

```html
<link
  rel="stylesheet"
  href="https://fonts.googleapis.com/css2?family=Recursive:slnt,wght,CASL,CRSV,MONO@-15..0,300..1000,0..1,0..1,0..1&display=swap"
/>
```

Nothing here changes the page outside the components, so remove the margin that
browsers put around it yourself: `body { margin: 0 }`.

Styles come in one file, `@0xrnp/dotzy/styles.css`. To load less, take
`@0xrnp/dotzy/base.css` and one file for each component, such as `@0xrnp/dotzy/button.css`.

## Next.js

Components work in server components as they are. The provider needs a client
component when visitors choose their own theme:

```tsx
'use client'
import { Dotzy, savedThemeScript, useSavedTheme } from '@0xrnp/dotzy'

export function Site({ children }: { children: React.ReactNode }) {
  const saved = useSavedTheme({ defaults: { theme: 'petrol' } })
  return (
    <Dotzy {...saved.provider}>
      <script>{savedThemeScript()}</script>
      {children}
    </Dotzy>
  )
}
```

Use `<Site>` in `app/layout.tsx`. The script puts the saved theme on the page
before the first paint. In a server component, props that are functions, such as
`run`, belong in a client component of your own.

For links that go through a router, components with links take `renderLink`:
`renderLink={(props) => <Link {...props} />}`.

## Signals

State is one word everywhere, given as `signal`.

| Signal     | Means                                          |
| ---------- | ---------------------------------------------- |
| `idle`     | Nothing is happening                           |
| `lit`      | Chosen or focused                              |
| `live`     | It works, and goes on working                  |
| `busy`     | Work is happening now                          |
| `done`     | Finished well                                  |
| `strained` | It works, but badly: slow, or close to a limit |
| `failed`   | It broke here                                  |
| `down`     | It is out because something before it failed   |
| `open`     | Not connected, on purpose                      |

Wires are hidden from screen readers. Components that take a signal say it in
text too.

## Make it yours

- Theme: `theme="catppuccin"`, `mode="light" | "dark" | "system"`. Every theme has
  both. The names are in `themeNames`.
- Colours: `colors={{ accent: 'var(--brand)' }}`. For green successes everywhere,
  `colors={{ done: 'var(--dz-good)' }}`. For one of them, `color="good"` or any
  CSS colour, on everything that shows work.
- One component: `className` or `style`. The library's styles are in a CSS layer
  called `dotzy`, so yours always win.
- Movement: `motion="lively"` (default), `"calm"` or `"off"`. A visitor who asks
  for less movement always gets it.
- Language: texts are props with an English default, and `locale` writes numbers
  and dates.

## For agents

- Import everything from `@0xrnp/dotzy`. Do not copy the look by hand: use the
  component, or `Wire` for a wire of your own.
- Colours, fonts and sizes are `--dz-*` variables. Use those, not raw colours.
- `hot` and `strain` mean damage. Never use them as decoration.
- Do not add a second provider, a reduced-motion rule or a dark-mode rule. The
  provider does this.
- Each component below has a page. Read it before you use the component.
