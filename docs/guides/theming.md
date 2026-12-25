---

title: Theming
description: Schemes, light and dark, your own colours and fonts, and the --dw-* variables.
order: 2
---

# Theming

## Scheme and mode

`theme` picks the scheme and `mode` picks light, dark or the visitor's setting.
Every scheme has both sides. The schemes are `ink`, `petrol`, `iris`,
`catppuccin`, `tokyo-night`, `rose-pine`, `gruvbox`, `dracula`, `nord`,
`everforest` and `kanagawa`, also listed in `themeNames`.

```tsx
import { Button, Dotwork } from 'dotwork'

export function App() {
  return (
    <Dotwork theme="gruvbox" mode="dark">
      <Button>publish</Button>
    </Dotwork>
  )
}
```

## Let the visitor choose

`useSavedTheme` keeps the choice and `ThemePicker` changes it.

```tsx
import { Dotwork, ThemePicker, useSavedTheme } from 'dotwork'

export function App() {
  const saved = useSavedTheme({ defaults: { theme: 'iris', mode: 'system' } })
  return (
    <Dotwork {...saved.provider}>
      <ThemePicker {...saved.picker} />
    </Dotwork>
  )
}
```

On a server rendered site also render `<script>{savedThemeScript()}</script>`
inside the provider. See [Getting started](getting-started.md).

## Your own colours

`colors` sets colours over those of the scheme. Any CSS colour works, including
`var(--brand)` and `light-dark(a, b)`. Give both sides with `light-dark`, or your
colour is the same in light and dark, and check that text stays readable on each.

```tsx
import { Button, Dotwork, Progress } from 'dotwork'

const colors = {
  accent: 'light-dark(#7a3e00, #ffb86b)',
  done: 'var(--dw-good)',
}

export function App() {
  return (
    <Dotwork theme="ink" colors={colors}>
      <Button>continue</Button>
      <Progress label="upload" value={100} signal="done" />
    </Dotwork>
  )
}
```

| Name                                                         | Used for                                                |
| ------------------------------------------------------------ | ------------------------------------------------------- |
| `ground`                                                     | the page                                                |
| `raised`                                                     | what sits above the page                                |
| `line`                                                       | borders and dividers                                    |
| `ink`, `quiet`, `faint`                                      | text, secondary text, disabled marks                    |
| `accent`                                                     | chosen, lit, pressed                                    |
| `live`, `busy`, `done`                                       | what works, runs and is finished (the accent until set) |
| `good`                                                       | added, or better than before                            |
| `strain`                                                     | working, but not well                                   |
| `hot`                                                        | failure, never decoration                               |
| `keyword`, `string`, `function`, `number`, `type`, `comment` | code                                                    |

## A theme of your own

`theme` also takes any name your CSS defines. Set all sixteen colours, each with a
light and a dark side: one that you leave out does not follow the mode. To change
only a few colours, use `colors` on a built-in scheme instead.

```css
[data-dw-theme="paper"] {
  --dw-ground: light-dark(#fdfaf3, #191714);
  --dw-raised: light-dark(#ffffff, #23201c);
  --dw-line: light-dark(#e4ddcf, #35302a);
  --dw-ink: light-dark(#1d1a16, #f2ede4);
  --dw-quiet: light-dark(#5c554b, #ada598);
  --dw-faint: light-dark(#857d70, #7d756a);
  --dw-accent: light-dark(#8a4b08, #f0b05a);
  --dw-hot: light-dark(#c0261c, #ff6b5e);
  --dw-strain: light-dark(#94440a, #ffb59e);
  --dw-good: light-dark(#2c7040, #a9d8b0);
  --dw-keyword: light-dark(#8a4b08, #f0b05a);
  --dw-string: light-dark(#5f4b10, #d9c9a8);
  --dw-function: light-dark(#1d1a16, #f2ede4);
  --dw-number: light-dark(#94440a, #ffb59e);
  --dw-type: light-dark(#4b3f8f, #c9c2f0);
  --dw-comment: light-dark(#5c554b, #ada598);
}
```

## Variables

The `--dw-*` variables are the theme. Use them in your own styles instead of raw
colours. Set the ones for type and shape on `:root` or on one part of a page. A
colour set on `:root` does not reach inside the provider, which sets its own: use
`colors` or a theme of your own.

- Colours: `--dw-ground`, `--dw-ink`, `--dw-accent` and the rest of the table above.
- Type: `--dw-font`, `--dw-font-prose`, `--dw-font-code`, `--dw-font-size`,
  `--dw-weight-strong`. Recursive's axes are set by `--dw-font-settings` and
  `--dw-font-prose-settings`.
- Shape: `--dw-radius` (0), `--dw-control` (height of controls, 46px), `--dw-pad`.

```css
:root {
  --dw-font: "JetBrains Mono", ui-monospace, monospace;
  --dw-font-prose: "Source Serif 4", Georgia, serif;
  --dw-control: 40px;
}
```

The library's styles are in a CSS layer called `dotwork`, so your own classes
always win. Each component takes `className`.
