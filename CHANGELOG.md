# Changelog

What came with each version, the newest first. A new component or prop raises the middle number, and
a fix the last one. Until 1.0 the middle number can also mean that something has to be changed in
your code, and then the version says what under "Change this".

## 0.2.0

### New components

- [OrgChart](https://dotzy.0xrnp.in/components/org-chart): who works with whom, as a tree that fits
  the width of the page.
- [BulletChart](https://dotzy.0xrnp.in/components/bullet-chart): values against their targets, one
  row each with its own scale.
- [LoadBalancerView](https://dotzy.0xrnp.in/components/load-balancer-view): who gets the next
  request, and what a slow or dead server does to the rest.
- [RateLimiterView](https://dotzy.0xrnp.in/components/rate-limiter-view): why some requests pass and
  others are refused, with two buckets and two windows.
- [WeekHours](https://dotzy.0xrnp.in/components/week-hours): the opening times of a week, to fill in
  or to read, with breaks and nights.
- [TreePicker](https://dotzy.0xrnp.in/components/tree-picker): several things out of a tree with
  checkboxes, with a search and children that load later.
- [MetroMap](https://dotzy.0xrnp.in/components/metro-map): lines and stations as wires, with routes
  that find their own changes.
- [FlameGraph](https://dotzy.0xrnp.in/components/flame-graph): where the time goes in a program,
  from a tree or the folded stacks of a profiler.
- [BloomFilterView](https://dotzy.0xrnp.in/components/bloom-filter-view): a row of bits that says
  "certainly not" or "perhaps" about a word.
- [PacketView](https://dotzy.0xrnp.in/components/packet-view): the fields of a header in rows of 32
  bits, each with an explanation.
- [BitView](https://dotzy.0xrnp.in/components/bit-view): a number as bits that a reader flips, with
  masks, shifts, sums and floats.
- [BTreeView](https://dotzy.0xrnp.in/components/b-tree-view): B-trees and B+ trees, whose full nodes
  split and send a key up.
- [RidgePlot](https://dotzy.0xrnp.in/components/ridge-plot): many curves one behind the other, from
  heights or single values.
- [ChordDiagram](https://dotzy.0xrnp.in/components/chord-diagram): flows both ways between the
  members of one group.
- [BumpChart](https://dotzy.0xrnp.in/components/bump-chart): who was first, second and third, from
  one moment to the next.
- [Waterfall](https://dotzy.0xrnp.in/components/waterfall): how a number came about, step by step,
  with sums worked out.
- [KeyValueField](https://dotzy.0xrnp.in/components/key-value-field): rows of a name and a value,
  with whole lists pasted at once and secrets hidden.
- [DurationField](https://dotzy.0xrnp.in/components/duration-field): how long something takes, typed
  as people write it and kept in seconds.
- [CopyButton](https://dotzy.0xrnp.in/components/copy-button): copies a text and says so, and shows
  it to copy by hand if the browser refuses.
- [SplitButton](https://dotzy.0xrnp.in/components/split-button): one thing to do, and a menu with
  other ways to do it.
- [RegexView](https://dotzy.0xrnp.in/components/regex-view): a regular expression as a railroad,
  with every part in plain words.
- [HashRing](https://dotzy.0xrnp.in/components/hash-ring): consistent hashing on a ring, with the
  keys that move when a server comes or goes.
- [CommentThread](https://dotzy.0xrnp.in/components/comment-thread): comments with replies on a
  wire, which can be resolved and opened again.
- [ShortcutField](https://dotzy.0xrnp.in/components/shortcut-field): people press the keys they
  want, and it says which are used elsewhere.
- [RecurrenceField](https://dotzy.0xrnp.in/components/recurrence-field): how often something
  happens, in a sentence, with the next dates and the rule for calendars.
- [ImageCrop](https://dotzy.0xrnp.in/components/image-crop): choose a part of a picture, such as for
  an avatar, without making a new file.
- [SignaturePad](https://dotzy.0xrnp.in/components/signature-pad): sign with a finger, a pen or a
  mouse, or type a name, and keep it as JSON.
- [DateTimeField](https://dotzy.0xrnp.in/components/date-time-field): a day and a time in one field,
  with limits that hold for the moment.
- [Uptime](https://dotzy.0xrnp.in/components/uptime): a status page, with how each service was on
  each of its last days.
- [BoxPlot](https://dotzy.0xrnp.in/components/box-plot): groups of values compared by their spread,
  with the median and what is far out.
- [FilterBuilder](https://dotzy.0xrnp.in/components/filter-builder): rules that people put together,
  and `matchesFilter` to use them on the page or on a server.
- [GitGraph](https://dotzy.0xrnp.in/components/git-graph): the history of a repository, with a lane
  for each branch.
- [AudioPlayer](https://dotzy.0xrnp.in/components/audio-player): a player whose bar is the sound
  itself, in dots.
- [CircuitView](https://dotzy.0xrnp.in/components/circuit-view): logic gates wired together, with
  inputs that a reader flips and latches that remember.
- [QRCode](https://dotzy.0xrnp.in/components/qr-code): a code to scan, made of dots, dark on light in
  every theme.

### Improvements

- [Table](https://dotzy.0xrnp.in/components/table) and
  [DataTable](https://dotzy.0xrnp.in/components/data-table): rows that open, with `renderDetail`.
- [Table](https://dotzy.0xrnp.in/components/table) and
  [DataTable](https://dotzy.0xrnp.in/components/data-table): `pinned` keeps the names, and the
  checkboxes before them, in place while the table scrolls sideways.
- [DataTable](https://dotzy.0xrnp.in/components/data-table): `filter` takes the rules of a
  [FilterBuilder](https://dotzy.0xrnp.in/components/filter-builder), on the page or through
  `onQueryChange` for a server.
- [Menu](https://dotzy.0xrnp.in/components/menu) and
  [ContextMenu](https://dotzy.0xrnp.in/components/context-menu): items that are on or off, and a
  choice of one. The menu stays open while people set them. A list with these is of `MenuEntry[]`.
- [VirtualList](https://dotzy.0xrnp.in/components/virtual-list): `onEndReached`, to load more when the
  end comes near. It says that it is loading, or that it failed, with a button to try again.

### Fixes

- [BarChart](https://dotzy.0xrnp.in/components/bar-chart) with bars that lie, and
  [Funnel](https://dotzy.0xrnp.in/components/funnel): the arrow keys up and down go the way they
  point.
- [VirtualList](https://dotzy.0xrnp.in/components/virtual-list): a last row that is higher than the
  list can be read to its end.
- Pictures with wires between nodes: a link that comes between others no longer makes wires change
  places at the next step.
- [Tree](https://dotzy.0xrnp.in/components/tree): on pages that read from right to left, its wires
  meet the names, and the arrow keys open and close the other way round.
- [DataTable](https://dotzy.0xrnp.in/components/data-table): the button for the columns keeps its
  width on a phone.
- [BarChart](https://dotzy.0xrnp.in/components/bar-chart) with bars that lie: on pages that read from
  right to left, the minus stands before its number.

## 0.1.0 (2026-12-26)

The first version.

- React 19 components drawn with dots: forms, layers, navigation, data, writing, pages of your own
  site, pictures that explain, a canvas and small games. Behaviour is built on Base UI.
- Twelve charts, a Gantt plan, and an editor and a reader for Markdown.
- Things made of dots for their own sake: a globe, weather, a sea, fish, cloth, a pet, and two that
  hear music.
- Space: a [black hole](https://dotzy.0xrnp.in/components/black-hole) that bends light, a
  [galaxy](https://dotzy.0xrnp.in/components/dot-galaxy), a
  [solar system](https://dotzy.0xrnp.in/components/solar-system), a
  [multiverse](https://dotzy.0xrnp.in/components/multiverse) whose worlds can be your projects,
  [spacetime](https://dotzy.0xrnp.in/components/spacetime) that bends under planets, a
  [supernova](https://dotzy.0xrnp.in/components/supernova) and a
  [wormhole](https://dotzy.0xrnp.in/components/wormhole).
- Themes with a light and a dark side, set on one provider.
- Two ways to install: the package, or a copy of one component's source through the shadcn CLI.
- A page of docs for each component in the package, and `llms.txt` for coding agents.
