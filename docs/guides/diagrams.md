---

title: Diagrams and maps
description: WireGraph, Pipeline, SchemaMap and Canvas, for things that are connected.
order: 8
---

# Diagrams and maps

Choose by what you have:

| You have                                        | Use         |
| ----------------------------------------------- | ----------- |
| parts that need each other, a few dozen at most | `WireGraph` |
| jobs of a build that need each other            | `Pipeline`  |
| database tables and their references            | `SchemaMap` |
| your own boxes, to pan, zoom, move and group    | `Canvas`    |

Each one needs a `label`, which is its name for screen readers. A `Canvas` is as
wide as its place and 560px high; give it `className` and set another `height`
there. A `SchemaMap` is 85% of the window, at most 780px.

## WireGraph

Names and links in, a drawing out. A link leads from what is needed to what needs
it. `needs: 'any'` means one of several is enough and `optional` means it can be
missed.

```tsx
import { WireGraph } from '@0xrnp/dotzy'

export function System() {
  return (
    <WireGraph
      label="how the shop is wired"
      nodes={[
        { id: 'db', label: 'database', signal: 'failed', note: 'stopped' },
        { id: 'api', label: 'api', signal: 'down' },
        { id: 'shop', label: 'shop', signal: 'down' },
      ]}
      links={[
        { from: 'db', to: 'api', signal: 'failed' },
        { from: 'api', to: 'shop', signal: 'down' },
      ]}
      onNodePress={(id) => console.log(id)}
    />
  )
}
```

## Pipeline

```tsx
import { Pipeline } from '@0xrnp/dotzy'

export function Release() {
  return (
    <Pipeline
      label="release 1.4"
      color="good"
      jobs={[
        { id: 'build', label: 'build', state: 'done' },
        { id: 'test', label: 'test', state: 'running', needs: ['build'] },
        { id: 'ship', label: 'ship', state: 'waiting', needs: ['test'] },
      ]}
    />
  )
}
```

## SchemaMap

```tsx
import { SchemaMap } from '@0xrnp/dotzy'

export function Schema() {
  return (
    <SchemaMap
      label="shop database"
      tables={[
        { name: 'users', columns: [{ name: 'id', type: 'uuid', key: 'primary' }] },
        {
          name: 'orders',
          columns: [
            { name: 'id', type: 'uuid', key: 'primary' },
            { name: 'user_id', type: 'uuid', key: 'foreign' },
          ],
        },
      ]}
      relations={[{ from: ['orders', 'user_id'], to: ['users', 'id'] }]}
    />
  )
}
```

## Canvas

Nodes without `x` and `y` are placed for you, and a person can move them. Draw a
node with `renderNode`. To keep the places, save them in `onNodeMove` and give
them back.

```tsx
import { Canvas, CanvasControls, CanvasMinimap } from '@0xrnp/dotzy'

export function Board() {
  return (
    <Canvas
      label="plan of the trip"
      nodes={[
        { id: 'train', label: 'night train' },
        { id: 'ferry', label: 'ferry' },
      ]}
      links={[{ from: 'train', to: 'ferry', label: '2 h', signal: 'live' }]}
      renderNode={(node) => <strong>{node.label}</strong>}
    >
      <CanvasControls />
      <CanvasMinimap />
    </Canvas>
  )
}
```
