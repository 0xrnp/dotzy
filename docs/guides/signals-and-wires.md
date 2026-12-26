---

title: Signals and wires
description: What each state means, colours for success, and when things move.
order: 3
---

# Signals and wires

State is one word everywhere, given as `signal`. The wire shows it, and the
component also says it in text for screen readers.

| Signal     | Means                                          | Looks         |
| ---------- | ---------------------------------------------- | ------------- |
| `idle`     | Nothing is happening                           | at rest       |
| `lit`      | Chosen or focused                              | lit           |
| `live`     | It works, and goes on working                  | flows         |
| `busy`     | Work is happening now                          | runs          |
| `done`     | Finished well                                  | whole and lit |
| `strained` | It works, but badly: slow, or close to a limit | frays         |
| `failed`   | It broke here                                  | broken        |
| `down`     | Out because something before it failed         | dim           |
| `open`     | Not connected, on purpose                      | a gap         |

```tsx
import { Progress, Status } from '@0xrnp/dotzy'

export function Services() {
  return (
    <>
      <Status signal="live">api is up</Status>
      <Status signal="strained">search is slow</Status>
      <Status signal="failed">mail is down</Status>
      <Progress label="backup" signal="busy" />
      <Progress label="import" value={62} />
    </>
  )
}
```

`lit` and `done` are different: `lit` is for what is chosen, `done` for work that
is finished, so a page can give them two colours.

## Colour of success

By default working, running and finished are all the accent colour. For green
successes everywhere, set `done` on the provider. For one component, give it
`color`.

```tsx
import { Dotzy, Status } from '@0xrnp/dotzy'

export function App() {
  return (
    <Dotzy colors={{ done: 'var(--dz-good)' }}>
      <Status signal="done">deployed</Status>
      <Status signal="live" color="good">
        serving
      </Status>
    </Dotzy>
  )
}
```

`color` takes `ink`, `accent`, `good`, `hot`, `strain`, `live`, `busy`, `done` or
any CSS colour. Damage keeps the colour of damage.

## A wire of your own

`Wire` draws the same states between your own things. It is hidden from screen
readers, so say the state in words too.

```tsx
import { Wire } from '@0xrnp/dotzy'

export function Link() {
  return (
    <p>
      <span>browser</span>
      <Wire signal="live" />
      <span>server (connected)</span>
    </p>
  )
}
```

## When things move

Only work keeps moving: `live`, `busy`, `strained`, and what stands in for content
that is loading. `motion` on the provider says how much.

| `motion`           | What moves                                      |
| ------------------ | ----------------------------------------------- |
| `lively` (default) | wires that work flow, changes animate           |
| `calm`             | changes animate and loading moves, nothing else |
| `off`              | nothing, results appear at once                 |

A visitor who asks their system for less movement always gets `off`. Do not add
reduced-motion rules of your own. A page where things keep moving should let
people stop it: `ThemePicker` has the movement choice when the saved theme holds
`motion`.

```tsx
import { Dotzy, Status } from '@0xrnp/dotzy'

export function App() {
  return (
    <Dotzy motion="calm">
      <Status signal="live">still until it changes</Status>
    </Dotzy>
  )
}
```
