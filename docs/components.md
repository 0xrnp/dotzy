# Components

What exists, what is being built, and what is left out on purpose. The yardstick
is the shadcn/ui list as read on 24 Dec 2026 (66 entries and its AI section).

## Ready

| Group            | Components                                                                                                                                                                                                                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Actions          | Button, Toggle, SegmentedControl, Toolbar, HoldButton, ConfirmDialog, Command                                                                                                                                                                                                                                |
| Forms            | Field, NumberField, PasswordField, OneTimeCode, TimeField, DatePicker, DateTimeField, Select, Combobox, Checkbox, RadioGroup, Switch, Slider, FileUpload, CodeField, Sentence, Form, FormSteps, RangeSlider, Calendar, DateRangeField, ColorField, Rating, TagField, InlineEdit, MentionField, FilterBuilder |
| Layers           | Dialog, Drawer, Popover, HoverCard, Tooltip, Menu, ContextMenu, Toasts, Tour, NotificationCentre                                                                                                                                                                                                             |
| Finding your way | Tabs, Accordion, Breadcrumb, Pagination, Sidebar, NavigationMenu, Menubar, Dock                                                                                                                                                                                                                              |
| Showing things   | Status, Badge, Avatar, Card, List, Separator, Kbd, Skeleton, Callout, Empty, Progress, Meter, ScrollArea, Prose, Carousel, SplitPane, Marquee, CountUp, AudioPlayer                                                                                                                                          |
| Data             | Table, DataTable, Chart, Sparkline, BarChart, Candlestick, Stat, Tree, Timeline, Steps, WireGraph, Donut, Scatter, Heatmap, Histogram, Radar, Funnel, Treemap, Sankey, VirtualList, SortableList, Kanban, EventCalendar, Gantt, JsonView, LogView, Pipeline, Trace, GitGraph, Uptime, BoxPlot                |
| AI               | Conversation, PromptInput, AgentRun, Terminal, Thinking, ToolCall, Sources, SourceMark, ModelPicker, TokenMeter, PlanList, Suggestions, VoiceInput, ArtifactFrame, DiffReview                                                                                                                                |
| Writing          | Article, Contents, SideNote, Footnotes, Definition, Cite, References, Figure, Equation, CodeBlock, StepThrough, PaperBreakdown, Compare, Quiz, Reveal, Heading, Quote, CodeTabs, Gallery, BeforeAfter, LinkCard, ReadingProgress, Markdown, Editor, mdxComponents                                            |
| Your own site    | Hero, ProjectList, PostList, Activity, Experience, SiteHeader, SiteFooter, SiteSearch, ThemePicker, useSavedTheme, PostNav, ShareLinks, Subscribe, Quotes, Pricing                                                                                                                                           |
| Explaining       | Player, ArrayView, TreeView, GraphView, GridView, LinkedListView, Sequence, StateMachine, CircuitView, QueueView, CacheView, HashTableView, MemoryView, EventLoopView                                                                                                                                        |
| Canvas           | Canvas with pan, zoom, groups and links that find their way, CanvasControls, CanvasMinimap, SchemaMap                                                                                                                                                                                                        |
| Made of dots     | DotDisplay, DotClock, WallClock, DotImage, DotReveal, DotMorph, DotMap, DotGlobe, Dot3D, DotField, DotWeather, DotWave, Particles, DotLoader, DotPet, DotBeat, DotTune, DotAquarium, ProgressRing, Gauge, QRCode, Burst, useBurst, DotFireworks, useFireworks                                                |
| Space            | BlackHole, DotGalaxy, SolarSystem, Multiverse, Spacetime, Supernova, Wormhole                                                                                                                                                                                                                                |
| Wires themselves | Wire (also the spinner), WireText, WireBeam, WireCloth                                                                                                                                                                                                                                                       |
| Small games      | GameBoard, SnakeGame, LifeBoard, NotFound                                                                                                                                                                                                                                                                    |

## Left out on purpose

- Aspect ratio: CSS has `aspect-ratio`.
- Direction: set `dir` on the page.
- Label, Input, Textarea, Input group: Field covers them, so a label is never forgotten.
- Native select: use `<select>`.
