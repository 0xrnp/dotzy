# Wirework

React component library. One behaviour per component, many looks.
Read `src/button/` before writing a component: it is the pattern to copy.

## Commands

- `pnpm agent:verify`: lint, types and tests. Run before you finish.
- `pnpm check`: the same plus the build.
- `pnpm dev`: the demo site.

## Layout

- `src/engine/`: drawing, no React. `src/look/`: provider, looks, themes.
- `src/<name>/`: one folder per component with `<name>.tsx`, `<name>.css`,
  `<name>.demo.tsx`, `<name>.test.tsx` and `index.ts`.
- `site/` finds every demo by itself. Never edit it to add a component.
- When working in parallel, stay inside your component folders. `src/index.ts`,
  `package.json`, `src/engine/` and `src/look/` belong to the integrator: report
  a needed change instead of making it.

## Rules for a component

1. Build behaviour on `@base-ui/react`. Its docs for the installed version are in
   `node_modules/@base-ui/react/docs/react/components/`. Read them; do not
   recall the API. Write your own behaviour only where Base UI has none.
2. A wire shows something that moves or is connected: progress, loading, a live
   state, a link between two things. It is never an underline, a border or a
   decoration. Anything you type or choose in sits in a `ww-box`. Draw wires with
   `<Wire>`, or `Diagram` from `src/picture/` for wires between nodes, never on a
   canvas of your own, and never check which look or theme
   is active.
3. Wires are hidden from assistive technology. The same state must be in text or
   ARIA as well.
4. Colours, font, radius and control height come from `--ww-*` variables. No raw
   colours. `--ww-hot` and `--ww-strain` mean damage, an error or a wrong answer,
   never decoration.
5. Movement uses the named presets in `src/look/tokens.css`: `--ww-move-snap`,
   `settle`, `reflow`, `glide`, `pop`. They are 0s when motion is off, so add no
   reduced-motion rule for transitions. Filled areas use the `ww-fill` class.
6. All CSS goes in `@layer wirework`, with class names starting `ww-`.
7. Popups render into `useLook().portal`, or they lose the look and theme.
8. Accept `className` and pass other props through. Show focus. Targets are at
   least 24px. Text contrast is at least 4.5:1.
9. Nothing loops in calm motion except loading.

## Tests

Test what a user meets: roles, keyboard, focus, busy and failure. The test
browser does not draw, so check looks in the demo site.
