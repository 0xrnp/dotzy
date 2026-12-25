import type { Signal } from '../engine/signal'

export interface GanttLabels {
  /** Names the choice between days, weeks, months and quarters. */
  scale: string
  day: string
  week: string
  month: string
  quarter: string
  today: string
  /** Heads of the columns, for screen readers. */
  task: string
  start: string
  end: string
  state: string
  /** Words for a signal, shown beside the name when it is more than going well. */
  signals: Partial<Record<Signal, string>>
  milestone: string
  /** The dates of a task cannot be read. */
  undated: string
  finished: (percent: string) => string
  needs: (names: string) => string
  /** Beside a task that starts before something it needs ends. */
  early: string
  /** The same for a screen reader. `day` is when it could begin. */
  earlyFor: (names: string, day: string) => string
  /** Beside a task that waits for itself, through others. */
  looped: string
  /** The end of everything depends on this task. */
  critical: string
  /** Beside a group that is folded. */
  inside: (count: number) => string
  /** Under the chart, for tasks that wait for each other. */
  loop: (names: string) => string
  quarterName: (quarter: string) => string
  /** Under a chart that can be changed. */
  hint: string
  /** Read out with the chart, when it can be changed. */
  help: string
  earlier: string
  later: string
  shorter: string
  longer: string
  putBack: string
  putDown: string
  /** Read out when a task is picked up, moved, put down, put back or refused. */
  lifted: (name: string, dates: string) => string
  moved: (dates: string) => string
  dropped: (name: string, dates: string) => string
  returned: (name: string, dates: string) => string
  failed: (name: string, dates: string) => string
}

export const ENGLISH: GanttLabels = {
  scale: 'Scale',
  day: 'Days',
  week: 'Weeks',
  month: 'Months',
  quarter: 'Quarters',
  today: 'Today',
  task: 'Task',
  start: 'Start',
  end: 'End',
  state: 'State',
  signals: {
    failed: 'failed',
    down: 'stopped',
    strained: 'late',
    open: 'on hold',
  },
  milestone: 'milestone',
  undated: 'no dates',
  finished: (percent) => `${percent} finished`,
  needs: (names) => `needs ${names}`,
  early: 'too early',
  earlyFor: (names, day) => `too early, ${names} ends first, so not before ${day}`,
  looped: 'waits for itself',
  critical: 'decides the end',
  inside: (count) => `${count} inside`,
  loop: (names) => `${names} wait for each other, so none of them can begin.`,
  quarterName: (quarter) => `Q${quarter}`,
  hint: 'Drag a task to move it, or an end to change its length. With a finger, hold it first.',
  help: 'Press space to pick up a task, then use the arrow keys. With Shift they change its length. Press space again to put it down, or Escape to put it back.',
  earlier: 'Earlier',
  later: 'Later',
  shorter: 'Shorter',
  longer: 'Longer',
  putBack: 'Put back',
  putDown: 'Put down',
  lifted: (name, dates) => `${name} picked up. ${dates}`,
  moved: (dates) => dates,
  dropped: (name, dates) => `${name} put down. ${dates}`,
  returned: (name, dates) => `${name} is where it was. ${dates}`,
  failed: (name, dates) => `${name} could not be moved, and is back at ${dates}`,
}
