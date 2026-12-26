# Dotzy

React component library, drawn with dots.
Read `src/button/` before writing a component: it is the pattern to copy.

## Commands

- `pnpm agent:verify`: lint, types, docs and tests. Run before you finish.
- `pnpm check`: the same plus the build.
- `pnpm dev`: the demo site.
- `pnpm dev:www`: the docs website in `www/`. `pnpm build:www` writes it to `www/dist`.

## Layout

- `src/engine/`: drawing, no React. `src/look/`: provider, themes, tokens.
- `src/<name>/`: one folder per component with `<name>.tsx`, `<name>.css`,
  `<name>.demo.tsx`, `<name>.test.tsx` and `index.ts`.
- `site/` and `www/` find every demo by themselves. Never edit them to add a component.
- When working in parallel, stay inside your component folders. `src/index.ts`,
  `package.json`, `src/engine/` and `src/look/` belong to the integrator: report
  a needed change instead of making it.

## The design is settled

The owner chose the dotted look: a wire under each field, button, tab and
choice, square corners, thin outlines, boxes that fill with dots, and bare names
in drawings. Refine it, never restyle it.

A complaint about a screen is about one thing on it. Find that thing and change
only that. If you cannot tell which it is, ask. Commit bce3842 redrew every
control after one complaint about a dropdown, and had to be taken back.

## Rules for a component

1. Build behaviour on `@base-ui/react`. Its docs for the installed version are in
   `node_modules/@base-ui/react/docs/react/components/`. Read them; do not
   recall the API. Write your own behaviour only where Base UI has none.
2. Say state with a `Signal` and draw it with `<Wire>`, or with `Diagram` from
   `src/picture/` for wires between nodes. Pictures made only of dots use
   `DotBoard` from `src/dot-board/`, and dots that leave the grid and fly use `Sheet`
   from `src/dot-morph/sheet.ts`. Never draw on a canvas in a component in any other
   way, and never check which theme is active. `lit` is for chosen or focused, `done`
   for work that is finished: a page can give the two different colours.
3. Wires are hidden from assistive technology. The same state must be in text or
   ARIA as well.
4. Colours, font, radius and control height come from `--dz-*` variables. No raw
   colours. `--dz-hot` and `--dz-strain` mean damage, an error or a wrong answer,
   never decoration.
5. Movement uses the named presets in `src/look/tokens.css`: `--dz-move-snap`,
   `settle`, `reflow`, `glide`, `pop`, `spring`, `burst`. They are 0s when motion is off, so add no
   reduced-motion rule for transitions. Filled areas use the `dz-fill` class.
   Signs are `<Icon>` from `src/look/icon.tsx` and chosen marks are `<Dots>` from
   `src/look/dots.tsx`, never typed characters. What floats has a `--dz-edge` border.
6. All CSS goes in `@layer dotzy`, with class names starting `dz-`.
7. Popups render into `useDotzy().portal`, or they lose the theme.
8. Accept `className` and pass other props through. Show focus. Targets are at
   least 24px. Text contrast is at least 4.5:1.
9. Only work keeps moving: a wire that is `live`, `busy` or `strained`, and what
   stands in for content that is loading. Trouble that is not work, such as an
   error under a field, gets `still: true` in its wire options. In calm motion
   only loading moves.
10. It renders on a server: no `window`, time or random number while rendering.
    Numbers and dates are written with `useLocale` from `src/look/locale.ts`, and
    `useLive` says when scripts run. `src/test/server.test.tsx` checks every demo.
11. What shows the state of work takes `color`, a `Tone`, and passes it to its
    wires. Damage keeps the colour of damage.

## Docs

`pnpm build` writes a page for each component from its types and its demo.
Say in a comment above each prop what it does, unless it means the same
everywhere (`USUAL` in `scripts/api.mjs`). The demo is also the example that
people copy, so it uses only what the package exports. `docs/start.md` is the
start of `llms.txt`.

## Versions

`CHANGELOG.md` is the only place that says what is new. The website makes its "What's new" page,
"Since 0.2.0" on a component's page and the list of new components from it. With a new component,
write a line under `### New components` of the version that is not out yet, with a link to its page:
`- [Comet](https://dotzy.0xrnp.in/components/comet): what it is, in one line.` Something that people
have to change in their code goes under `### Change this`. The version on top is the one in
`package.json`, and a date in brackets after it means that it is out.

## Tests

Test what a user meets: roles, keyboard, focus, busy and failure. The test
browser does not draw, so check looks in the demo site.
