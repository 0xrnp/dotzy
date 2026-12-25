import { type KeyboardEvent, type MouseEvent, type PointerEvent, useEffect, useRef } from 'react'

/** Nobody reads a question and answers it in less. In milliseconds. */
const GLANCE = 300

interface Question {
  /** What it asks about. Another one makes it a new question in the same place. */
  about: readonly unknown[]
  /** When it could be seen for the first time, or came to where the pointer was. */
  since: number
  /** It took the place of another one. */
  isNew: boolean
}

/** The last answer that a pointer gave on this page, to whichever question. */
let last: { question: Question; at: number } | undefined

const pointer = { x: Number.NaN, y: Number.NaN }
const follow = (event: globalThis.PointerEvent) => {
  pointer.x = event.clientX
  pointer.y = event.clientY
}
let followers = 0

/**
 * Tells an answer from a press that was meant for something else: the second half of a double click,
 * a key that is held, or a click on what stood in this place a moment ago.
 */
class Questions {
  #all = new Map<string, Question>()

  /** Call it after each render with every question that is on the page, by its place. */
  show(all: Iterable<readonly [place: string, about: readonly unknown[]]>): void {
    const next = new Map<string, Question>()
    const fresh: Question[] = []
    for (const [place, about] of all) {
      const before = this.#all.get(place)
      if (before && isSame(before.about, about)) {
        next.set(place, before)
        continue
      }
      const question = { about, since: Number.POSITIVE_INFINITY, isNew: before !== undefined }
      next.set(place, question)
      fresh.push(question)
    }
    this.#all = next
    if (fresh.length === 0) return
    // Counted from when it is drawn, which can be much later on a page that has a lot to do.
    requestAnimationFrame(() => {
      const now = performance.now()
      for (const question of fresh) question.since = now
    })
  }

  /** The pointer is over the buttons of a question. If it did not move, the question did. */
  enter(place: string, event: PointerEvent): void {
    const question = this.#all.get(place)
    if (!question || event.pointerType === 'touch') return
    const { clientX: x, clientY: y } = event
    // Tools that test a page without a layout have the pointer at 0, 0 all the time.
    if ((x !== 0 || y !== 0) && x === pointer.x && y === pointer.y) {
      question.since = Math.max(question.since, event.timeStamp)
    }
  }

  /** Whether this press is an answer. */
  counts(place: string, event: MouseEvent | KeyboardEvent): boolean {
    const question = this.#all.get(place)
    if (!question) return false
    const at = event.timeStamp
    const isEarly = at - question.since < GLANCE
    if ('key' in event) {
      // The keyboard was here before the question only if another one stood here.
      return !event.repeat && !(question.isNew && isEarly)
    }
    // A click that comes from the keyboard or from assistive technology has no detail.
    if (event.detail === 0) return !(question.isNew && isEarly)
    const isEcho = last !== undefined && last.question !== question && at - last.at < GLANCE
    if (event.detail > 1 || isEarly || isEcho) return false
    last = { question, at }
    return true
  }
}

const isSame = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((one, i) => one === b[i])

export function useQuestions(): Questions {
  const questions = useRef<Questions>(undefined)
  questions.current ??= new Questions()
  useEffect(() => {
    if (followers++ === 0) addEventListener('pointermove', follow, { capture: true, passive: true })
    return () => {
      if (--followers === 0) removeEventListener('pointermove', follow, { capture: true })
    }
  }, [])
  return questions.current
}
