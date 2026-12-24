# Wirework

React components drawn with dots, for tools, personal sites and explanations. A
dotted wire runs under everything you can use and between everything that is
connected. It flows when things are fine, runs while work is happening, frays
under strain and breaks on failure.

Status: early, and not published yet. [docs/components.md](docs/components.md)
lists what is ready.

```tsx
import { Button, Wirework, wireLook } from 'wirework'
import 'wirework/styles.css'

;<Wirework look={wireLook} theme="ink">
  <Button run={save}>save changes</Button>
</Wirework>
```

## Make it yours

| You want to change   | Do this                                                                          |
| -------------------- | -------------------------------------------------------------------------------- |
| Colours              | `theme="catppuccin"` and `mode="light"`, or `theme={{ accent: 'var(--brand)' }}` |
| One component        | `className` or `style`. Library CSS sits in a layer, so yours wins               |
| Shape and type       | Set the `--ww-*` variables under your own `[data-ww-look='name']`                |
| How states are drawn | Pass your own `{ name, painter }` as `look`                                      |
| Amount of movement   | `motion="calm"` (default), `"lively"` or `"off"`                                 |

The visitor's reduced-motion setting always wins. The drawing engine has no
React in it and is available from `wirework/engine`.

## Work on it

Needs Node 22 or newer and pnpm.

```sh
pnpm install
pnpm dev     # the demo site
pnpm check   # lint, types, tests, build
```
