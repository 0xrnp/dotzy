# Components

What exists, what is being built, and what is left out on purpose. The yardstick
is the shadcn/ui list as read on 24 Dec 2026 (66 entries and its AI section).

## Ready

Button, Command, DatePicker, Dialog, Field (text and multi-line), FileUpload,
Menu, Popover, Select, Sentence, Slider, Steps, Switch, Table, Tabs, Toast,
Tooltip, Wire (also the spinner).

## Being built

| Group            | Components                                                                                               |
| ---------------- | -------------------------------------------------------------------------------------------------------- |
| Graphs and code  | WireGraph, CodeField                                                                                     |
| Choices          | Checkbox, RadioGroup, Toggle, SegmentedControl, NumberField, OneTimeCode, Combobox, TimeField            |
| Layers           | ConfirmDialog, HoldButton, Drawer, ContextMenu, HoverCard                                                |
| Finding your way | Accordion, Breadcrumb, Pagination, Sidebar, NavigationMenu, Menubar, Toolbar                             |
| Showing things   | Status, Avatar, Card, Separator, Kbd, Skeleton, Callout, Empty, Progress, Meter, List, ScrollArea, Prose |
| Data             | Chart, Sparkline, Stat, DataTable, CodeBlock, Tree, Timeline                                             |
| AI and layout    | Conversation, PromptInput, AgentRun, Terminal, SplitPane, Carousel                                       |

## Left out on purpose

- Aspect ratio: CSS has `aspect-ratio`.
- Direction: set `dir` on the page.
- Label, Input, Textarea, Input group: Field covers them, so a label is never forgotten.
- Native select: use `<select>`.
