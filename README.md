# Dotwork

React components drawn with dots, for tools, personal sites and explanations. A
dotted wire runs under everything you can use and between everything that is
connected. It flows when things are fine, runs while work is happening, frays
under strain and breaks on failure.

Status: early, and not published yet. [docs/components.md](docs/components.md)
lists what is ready.

```tsx
import { Button, Dotwork } from 'dotwork'
import 'dotwork/styles.css'

;<Dotwork theme="ink">
  <Button run={save}>save changes</Button>
</Dotwork>
```

An app only gets the components it uses. For styles there is `dotwork/styles.css`
with everything, or `dotwork/base.css` and one file for each component, such as
`dotwork/button.css`.

## Make it yours

| You want to change  | Do this                                                                           |
| ------------------- | --------------------------------------------------------------------------------- |
| Colours             | `theme="catppuccin"`, `mode="light"`, `colors={{ accent: 'var(--brand)' }}`       |
| Colour of work      | `colors={{ done: 'var(--dw-good)' }}` for green successes. Also `live` and `busy` |
| One wire or one run | `color="good"`, or any CSS colour, on `Wire`, `WireGraph`, `Status`, `Steps`...   |
| One component       | `className` or `style`. Library CSS sits in a layer, so yours wins                |
| Shape and type      | Set `--dw-radius`, `--dw-font` and the others from `src/look/tokens.css`          |
| Amount of movement  | `motion="lively"` (default), `"calm"` or `"off"`                                  |
| Dates and numbers   | `locale="en-IN"`. Left out, everyone sees them as their own browser writes them   |

What works keeps flowing. In `calm` only loading moves, and in `off` nothing does.
The visitor's reduced-motion setting always wins. The drawing engine has no
React in it and is available from `dotwork/engine`.

## Docs

[docs/start.md](docs/start.md) is the guide. The package brings its docs along:
`dist/llms.txt` leads to a page for each component with its props, types and a
whole example, for people and for coding agents.

## Work on it

Needs Node 22 or newer and pnpm.

```sh
pnpm install
pnpm dev     # the demo site
pnpm check   # lint, types, tests, build
```
