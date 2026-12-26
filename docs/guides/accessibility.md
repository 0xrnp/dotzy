---

title: Accessibility
description: What the library does for you, and what stays yours.
order: 12
---

# Accessibility

## What the components do

- Behaviour is built on Base UI: keyboard, focus and ARIA for menus, dialogs,
  selects and the rest.
- Wires are drawings and are hidden from screen readers. A component that takes a
  `signal` says the state in text too.
- Focus is shown. Targets are at least 24px.
- Movement stops for a visitor who asks their system for less of it.
- What can be dragged, such as sortable rows, kanban cards and canvas nodes, can
  also be moved with the arrow keys.

No library makes a page accessible by itself. Test yours with a keyboard and a
screen reader.

## What stays yours

**Name everything.** `label` is required where a component needs a name. A
placeholder or a tooltip is not a label. A button with only a drawing needs
`aria-label`.

```tsx
import { Button, Field, Tooltip } from '@0xrnp/dotzy'

export function Row() {
  return (
    <>
      <Field label="search the logs" name="q" type="search" />
      <Tooltip content="Refresh the list">
        <Button variant="quiet" aria-label="Refresh the list">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M3 8a5 5 0 1 0 2-4M5 1v3h3" fill="none" stroke="currentColor" />
          </svg>
        </Button>
      </Tooltip>
    </>
  )
}
```

**Say states in words.** When you draw a `Wire` of your own, write what it means
beside it.

```tsx
import { Status } from '@0xrnp/dotzy'

export function Health() {
  return <Status signal="failed">payments are down</Status>
}
```

**Do not rely on colour.** `hot` and `strain` mean damage. Keep a word or a shape
with every colour.

**Keep headings in order.** Components that print headings take `headingLevel`.

**Check your colours.** If you give `colors` or a theme of your own, check in
light and dark that text reads at 4.5:1 against `ground` and `raised`.

**Give the page a language** (`<html lang="en">`), one `main` and a title.
`SiteHeader` adds the link that skips to `main id="content"`.
