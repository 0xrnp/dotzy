# Dotzy

React components drawn with dots, for tools, personal sites and explanations. A
dotted wire runs under everything you can use and between everything that is
connected. It flows when things are fine, runs while work is happening, frays
under strain and breaks on failure.

[![A black hole made of dots swallows a star](https://raw.githubusercontent.com/0xrnp/dotzy/main/.github/black-hole.gif)](https://dotzy.0xrnp.in/components/black-hole)

Website: [dotzy.0xrnp.in](https://dotzy.0xrnp.in). Version 0.1.0: the first one, so
names and props can still change.

## Install

It needs React 19. Take the package, or copy the source of single components into
your project.

### The package

```sh
npm install @0xrnp/dotzy
```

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

An app only gets the code of the components it uses. `@0xrnp/dotzy/styles.css` holds
the styles of all of them. To load less, take `@0xrnp/dotzy/base.css` and one file for
each component, such as `@0xrnp/dotzy/button.css`.

### The source

With the [shadcn CLI](https://ui.shadcn.com/docs/cli), in a project that has a
`components.json` (`npx shadcn@latest init` writes one):

```sh
npx shadcn@latest add https://dotzy.0xrnp.in/r/button.json
```

The component, what it is built from and their styles arrive in
`components/dotzy/`, and the npm packages they need are installed. The code is
yours to change. Each folder of the library is one item, named like its style
sheet: `date-picker`, `canvas`, `look`.

```tsx
import { Button } from '@/components/dotzy/button'
import { Dotzy } from '@/components/dotzy/look/provider'
```

The styles are imported by the components, so there is no style sheet to add. A
later `add` leaves your files alone unless you say to overwrite them. In a
project with TypeScript, `react-dom` needs `@types/react-dom`.

## First use

`<Dotzy>` goes around the page, once. It gives everything in it the theme, and
popups and messages need it.

The look uses the font Recursive, which does not come along. Load it with all its
axes, or set `--dz-font` to a font of your own:

```html
<link
  rel="stylesheet"
  href="https://fonts.googleapis.com/css2?family=Recursive:slnt,wght,CASL,CRSV,MONO@-15..0,300..1000,0..1,0..1,0..1&display=swap"
/>
```

Nothing changes the page outside the components, so remove the margin that
browsers put around it yourself: `body { margin: 0 }`.

In Next.js the components work in server components as they are. Props that are
functions, such as `run`, belong in a client component of your own.

### With Tailwind 4

Name the order of the layers above the import, or Tailwind's reset takes the
outlines of the components away:

```css
@layer theme, base, dotzy, components, utilities;
@import "tailwindcss";
```

The line only counts if that file is loaded before any style of Dotzy, because
the first one to name a layer sets its place. Import it first, above the imports
of `Dotzy`, of its components and of its style sheets: at the top of
`main.tsx` in Vite, or of `app/layout.tsx` in Next.js. Your utility classes then
win over the look, and the look wins over the reset.

## Theming

| You want to change  | Do this                                                                           |
| ------------------- | --------------------------------------------------------------------------------- |
| Theme and side      | `theme="catppuccin"`, `mode="light"`, `"dark"` or `"system"`                      |
| Colours             | `colors={{ accent: 'var(--brand)' }}`                                             |
| Colour of work      | `colors={{ done: 'var(--dz-good)' }}` for green successes. Also `live` and `busy` |
| One wire or one run | `color="good"`, or any CSS colour, on `Wire`, `WireGraph`, `Status`, `Steps`...   |
| One component       | `className` or `style`. Library CSS sits in a layer, so yours wins                |
| Shape and type      | Set `--dz-radius`, `--dz-font` and the other `--dz-*` variables                   |
| Amount of movement  | `motion="lively"` (default), `"calm"` or `"off"`                                  |
| Dates and numbers   | `locale="en-IN"`. Left out, everyone sees them as their own browser writes them   |

The names of the themes are in `themeNames`. What works keeps flowing. In `calm`
only loading moves, and in `off` nothing does. The visitor's reduced-motion
setting always wins. The drawing engine has no React in it and is available from
`@0xrnp/dotzy/engine`.

## Docs

- [dotzy.0xrnp.in](https://dotzy.0xrnp.in): every component with a live demo.
- [docs/start.md](https://github.com/0xrnp/dotzy/blob/main/docs/start.md): the guide.
- [docs/components.md](https://github.com/0xrnp/dotzy/blob/main/docs/components.md): what there is.
- [docs/guides](https://github.com/0xrnp/dotzy/tree/main/docs/guides): how to use it well.
  [skills/dotzy](https://github.com/0xrnp/dotzy/tree/main/skills/dotzy) teaches a
  coding agent the same, and comes with the package.
- The package brings its docs along for people and coding agents:
  `node_modules/@0xrnp/dotzy/dist/llms.txt` leads to a page for each component with its
  props, types and a whole example.
- [CHANGELOG.md](CHANGELOG.md), [issues](https://github.com/0xrnp/dotzy/issues).

## Work on it

Needs Node 22.18 or newer and pnpm.

```sh
pnpm install
pnpm dev       # the demo site
pnpm check     # lint, types, tests, build
pnpm registry  # the source registry, in dist/r
```

MIT licence.
