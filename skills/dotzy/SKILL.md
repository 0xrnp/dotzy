---

name: dotzy
description: Build interfaces with Dotzy, the React 19 library of components drawn with dots (the `@0xrnp/dotzy` package). Load it when a project depends on `@0xrnp/dotzy`, or when asked to build or change a page, dashboard, blog, portfolio, form, diagram, explanation or agent screen with it.
---

# Dotzy

React 19 components where a dotted wire runs under what can be used and between
what is connected, and says what state it is in. Use its components. Do not copy
the look by hand.

## Before you write

1. Pick the component from the table.
2. Read its page before using it. Props are not guessable.
   - Installed: `node_modules/@0xrnp/dotzy/dist/docs/<folder>.md`, all listed in
     `node_modules/@0xrnp/dotzy/dist/llms.txt`.
   - Otherwise: `https://dotzy.0xrnp.in/llms.txt` and
     `https://dotzy.0xrnp.in/docs/<folder>.md`.
3. For a whole page, start from [references/pages.md](references/pages.md).
4. Type-check, then look at the page in a browser, wide and narrow.

Folder names are not always the component name: `ProjectList` is in `project`,
`SiteHeader` in `site-frame`, `SegmentedControl` in `toggle`, `Meter` in
`progress`, `CheckboxGroup` in `checkbox`. Find a name with
`grep -l "^## Name$" node_modules/@0xrnp/dotzy/dist/docs/*.md`.

## Setup, once

```tsx
import { Button, Dotzy } from '@0xrnp/dotzy'
import type { ReactNode } from 'react'
import '@0xrnp/dotzy/styles.css'

export function App({ children }: { children?: ReactNode }) {
  return (
    <Dotzy theme="ink" mode="system" style={{ minHeight: '100dvh' }}>
      {children}
      <Button>save</Button>
    </Dotzy>
  )
}
```

Also `body { margin: 0 }` (the provider changes nothing outside itself), and load the font Recursive or set `--dz-font`.
Next.js, saved themes and theming: [references/setup.md](references/setup.md).

## Which component

| Need                                       | Use                                                                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| do something                               | `Button` (`run` shows the progress)                                                                                 |
| destroy something                          | `ConfirmDialog`, `HoldButton`                                                                                       |
| on or off, now                             | `Switch`                                                                                                            |
| agree, or several of a list                | `Checkbox`, `CheckboxGroup`                                                                                         |
| one of 2 to 4                              | `SegmentedControl`, `RadioGroup`                                                                                    |
| one of many                                | `Select`; `Combobox` to type and filter                                                                             |
| text, long text                            | `Field`, `Field multiline`                                                                                          |
| text with formatting, as Markdown          | `Editor` to write, `Markdown` to show                                                                               |
| people or places named in a text           | `MentionField`                                                                                                      |
| number, date, time, code, tags             | `NumberField`, `DatePicker`, `TimeField`, `OneTimeCode`, `TagField`                                                 |
| a form                                     | `Form`; `FormSteps` when long                                                                                       |
| a panel over the page                      | `Dialog`, `Drawer`, `Popover`                                                                                       |
| actions behind a button                    | `Menu`; commands to search: `Command`                                                                               |
| a message that stays, or passes            | `Callout`; `Toasts` with `useToast`                                                                                 |
| what has happened, to look up later        | `NotificationCentre`                                                                                                |
| show somebody round a page                 | `Tour`                                                                                                              |
| nothing there, or on its way               | `Empty`, `Skeleton`                                                                                                 |
| state of a thing                           | `Status`; `Badge` for a label                                                                                       |
| work that ends, or a level                 | `Progress`, `Meter`                                                                                                 |
| one number, a trend                        | `Stat`, `Sparkline`, `Chart`                                                                                        |
| a number that counts up                    | `CountUp`                                                                                                           |
| values beside each other, parts of a whole | `BarChart`, `Donut`, `Treemap`                                                                                      |
| one thing over many qualities              | `Radar`                                                                                                             |
| who goes on, and what flows where          | `Funnel`, `Sankey`                                                                                                  |
| prices of a day                            | `Candlestick`                                                                                                       |
| two numbers, how often, how much where     | `Scatter`, `Histogram`, `Heatmap`, `DotMap`                                                                         |
| rows                                       | `Table`; `DataTable` for search and pages; `List`                                                                   |
| a log                                      | `LogView`                                                                                                           |
| connected parts, jobs, tables              | `WireGraph`, `Pipeline`, `SchemaMap`, `Canvas`                                                                      |
| a plan with days; cards by state           | `Gantt`; `Kanban`                                                                                                   |
| dates of a month or week                   | `EventCalendar`                                                                                                     |
| explain step by step                       | `Player` with `ArrayView`, `TreeView`, `Sequence` and others                                                        |
| chat, agent at work, program output        | `Conversation` with `PromptInput`, `AgentRun`, `Terminal`                                                           |
| model thinking, tool call to approve       | `Thinking`, `ToolCall`                                                                                              |
| sources, plan, changes to accept           | `Sources`, `PlanList`, `DiffReview`                                                                                 |
| model choice, context use, made things     | `ModelPicker`, `TokenMeter`, `ArtifactFrame`                                                                        |
| article                                    | `Article`, `Heading`, `CodeBlock`, `Quiz`, `Prose`                                                                  |
| personal site                              | `SiteHeader`, `Hero`, `ProjectList`, `PostList`, `Experience`, `SiteFooter`                                         |
| sections of an app                         | `Tabs`, `Sidebar`, `Breadcrumb`                                                                                     |
| a few places, always at hand               | `Dock`                                                                                                              |
| names that run past                        | `Marquee`                                                                                                           |
| one beautiful thing on a page              | `DotGlobe`, `DotGalaxy`, `BlackHole`, `Multiverse`, `Spacetime`, `SolarSystem`, `Dot3D`, `DotAquarium`, `WireCloth` |
| a background behind words                  | `DotField`, `Particles`, `DotWeather`, `DotWave`                                                                    |
| something that appears, or changes shape   | `DotReveal`, `DotMorph`                                                                                             |
| something to celebrate; company            | `useFireworks`, `useBurst`; `DotPet`                                                                                |
| the time                                   | `DotClock`, `WallClock`                                                                                             |
| music, or a tune to hum                    | `DotBeat`, `DotTune`                                                                                                |

## Rules that are often broken

- **One beautiful thing on a page.** Two that move cost frames on a slow computer and fight for the eye.
- **One `<Dotzy>`**, around the whole page. Never a second one for a part.
- **State is a `signal`**, not a colour: `idle`, `lit`, `live`, `busy`, `done`,
  `strained`, `failed`, `down`, `open`. `Steps` and `Pipeline` take `state`
  instead: `waiting`, `running`, `done`, `failed`, `skipped`.
- **`hot` and `strain` mean damage.** Never decoration.
- **No raw colours, fonts or radii** in your CSS: use `--dz-*`. No dark-mode or
  reduced-motion rules of your own.
- **Do not restyle**: no cards with shadows, gradients or rounded boxes around the
  components.
- **Popups of your own** render into `useDotzy().portal`, or they lose the theme.
- **Label everything.** `label` is the name, a `placeholder` is not.
- **Fields are read by `name`** inside `Form`. Server errors are returned by the
  same names. The summary at the top always lists them; `error={errors.name}` also
  shows one at its field. `FileUpload` is not read: it sends files with `upload`.
- **`run` and `onSubmit` must be async** (return a promise). Throw to show failure;
  `fetch` does not throw on an error status.
- **Sizes**: `Button` has `size="small"`. Control height is `--dz-control`.
  `Conversation` fills its parent, so give the parent a height. `Canvas` is 560px
  high.
- **Server rendering**: no `window`, time or random number while rendering.
  Functions as props only from `'use client'` files.
- **Lay out the page yourself.** Header, footer and side bar run to the edge of
  what holds them.
- **Import from `@0xrnp/dotzy`** only. Icons of the library and its locale hook are not
  exported.
- **A sortable column has `sortBy`**, not `sortable`. A `DataTable` column is a
  `TableColumn` with more, and `TableColumn` is described in `table.md`, not in
  `data-table.md`.
- **Data shapes** (`items`, `steps`, `frames`) are typed: read the `## Types`
  section of the page.

The longer guides, task by task, are listed in `llms.txt` under Guides.
