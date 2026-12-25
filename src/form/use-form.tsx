import {
  type ComponentProps,
  type ReactNode,
  type SubmitEvent,
  useEffect,
  useRef,
  useState,
  useTransition,
} from 'react'
import { flushSync } from 'react-dom'
import { Button, type ButtonTask } from '../button'
import { useLive } from '../look/use-live'
import { answerTo, type FormErrors, type Problem, problemsIn, problemsOf } from './problems'
import { Summary } from './summary'
// Finds labels and messages by the names that the fields give them.
import '../field/field.css'
import './form.css'

export interface FormTask {
  /** Aborts when the form is removed before the answer comes. */
  signal: AbortSignal
}

/** What every form takes, whatever is in it. */
export interface FormWork
  extends Omit<ComponentProps<'form'>, 'action' | 'className' | 'children' | 'onSubmit'> {
  /**
   * Where the browser sends the form, or a function such as that of `useActionState`, which gives
   * back what is wrong as `errors`. Unlike in a plain form, what was filled in stays.
   */
  action?: ComponentProps<'form'>['action']
  /**
   * Sends what was filled in, as `action` would get it. Return nothing when it is saved, or what is
   * wrong by field name. A name that no field has, such as `form`, is for the form as a whole.
   */
  onSubmit?:
    | ((
        values: FormData,
        task: FormTask,
      ) => Promise<FormErrors | undefined> | Promise<void> | FormErrors | undefined)
    | undefined
  /** Runs before sending, after the browser's own checks. For what is about several fields. */
  check?: ((values: FormData) => FormErrors | undefined) | undefined
  /** What is wrong already, such as in the answer to a form that was sent without scripts. */
  errors?: FormErrors | undefined
  /** Called when `onSubmit` rejects. Without it the error goes to the global error handler. */
  onSubmitError?: ((error: unknown) => void) | undefined
  submitLabel?: ReactNode
  busyLabel?: ReactNode
  doneLabel?: ReactNode
  failedLabel?: ReactNode
  /** Heads the list of what is wrong. `left` counts what has not been changed since. */
  summaryTitle?: ((left: number) => string) | undefined
  changedLabel?: string | undefined
  /** Said when `onSubmit` rejects. */
  failedMessage?: ((error: unknown) => string) | undefined
  /** Beside the button. One with `formNoValidate`, such as for a draft, sends without the checks. */
  actions?: ReactNode
}

/** One part of a form, checked before the next. */
export interface FormPart {
  element: Element | null
  /** What is wrong with it beyond what its fields say themselves. */
  check?: ((values: FormData) => FormErrors | undefined) | undefined
  /** Called when nothing is. */
  pass: () => void
}

export interface FormStage {
  /** The part to check, unless the button that was pressed sends all of it. */
  part?: ((submitter: HTMLElement | null) => FormPart | undefined) | undefined
  /** Puts what a link of the summary leads to on the page. */
  reveal?: ((target: HTMLElement) => void) | undefined
  /** Called as all of it is sent. What it gives back is called when that was accepted. */
  sending?: (() => () => void) | undefined
}

const NOTHING: FormErrors = {}
/** An object made anew for every render still says the same. */
const asked = (errors: FormErrors) => JSON.stringify(errors)
const isWrong = (errors: FormErrors) => Object.values(errors).some(Boolean)
const listed = (errors: FormErrors): Problem[] =>
  Object.entries(errors).flatMap(([name, message]) =>
    message ? [{ name, message, label: '' }] : [],
  )

function titleFor(left: number) {
  if (left === 0) return 'All of it changed. Send it again.'
  return left === 1 ? '1 thing to put right' : `${left} things to put right`
}

/** What a function given as `action` works on. The submit event starts it, so React knows of it. */
interface Act {
  values: FormData
  started: boolean
  done: () => void
}

/** Ends the work of the button when the form itself has said why. */
class Refused extends Error {}

/** A button with `formNoValidate`, such as one that keeps a draft. */
const unchecked = (button: HTMLElement | null) => button?.hasAttribute('formnovalidate') ?? false

/** Checks, sends, and says what is wrong. `Form` and `FormSteps` draw it. */
export function useForm(
  {
    onSubmit,
    action,
    check,
    errors: given = NOTHING,
    onSubmitError,
    submitLabel = 'Send',
    busyLabel = 'Sending',
    doneLabel = 'Sent',
    failedLabel = 'Not sent, try again',
    summaryTitle = titleFor,
    changedLabel = 'changed',
    failedMessage = () => 'It could not be sent. What you filled in is still here.',
    noValidate,
    onReset,
    onInput,
    onFocus,
    onBlur,
    ...rest
  }: Omit<FormWork, 'actions'>,
  { part, reveal, sending }: FormStage = {},
) {
  const live = useLive()
  const [problems, setProblems] = useState(() => listed(given))
  const [failure, setFailure] = useState<string>()
  const [touches, setTouches] = useState(0)
  const summary = useRef<HTMLElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  /** Another button of the form that was pressed, such as one for a draft. */
  const pressed = useRef<HTMLElement>(null)
  /** The button that is at work. */
  const sender = useRef<HTMLElement>(null)
  /** The problems as they were found, and in what. */
  const found = useRef<{ problems: Problem[]; values: FormData }>(undefined)
  const takesFocus = useRef(false)
  const answered = useRef(asked(NOTHING))
  /** The errors that the page had when the form was sent. Others are an answer, whatever they say. */
  const old = useRef<FormErrors>(undefined)
  const act = useRef<Act>(undefined)
  const [acting, startActing] = useTransition()

  const errors = Object.fromEntries(
    problems.filter(({ changed }) => !changed).map(({ name, message }) => [name, message]),
  )
  const latest = useRef({ check, errors, given })
  latest.current = { check, errors, given }

  const show = (next: Problem[], values: FormData) => {
    found.current = { problems: next, values }
    // Whoever has gone on to another field meanwhile stays there. The button says that it failed.
    const at = document.activeElement
    takesFocus.current =
      !at || [document.body, button.current, sender.current].some((one) => one === at)
    setProblems(next)
  }

  // After the summary is on the page.
  useEffect(() => {
    if (problems.length > 0 && takesFocus.current) summary.current?.focus()
    takesFocus.current = false
  }, [problems])

  const [first] = useState(() => asked(given))
  useEffect(() => {
    const form = button.current?.form
    const now = asked(given)
    const again = old.current !== undefined && old.current !== given && isWrong(given)
    // While an action works, what it has answered is not known yet.
    if (!form || act.current || (answered.current === now && !again)) return
    answered.current = now
    old.current = undefined
    show(problemsOf(form, given), new FormData(form))
    // A page that opens with errors does not jump to them.
    if (now === first && !again) takesFocus.current = false
  })
  useEffect(() => {
    if (acting || !act.current?.started) return
    act.current.done()
    act.current = undefined
  }, [acting])

  // Runs after what was touched has drawn its new value.
  useEffect(() => {
    const form = button.current?.form
    if (touches === 0 || !form || !found.current) return
    const { problems: before, values } = found.current
    const now = new FormData(form)
    const { check: ask, errors: said } = latest.current
    const wrong = problemsIn(form, { more: ask?.(now), said })
    setProblems(
      before.map((problem) => {
        const { name, target, checked } = problem
        const still = wrong.find((one) => one.target === target && one.name === name)
        if (still) return still
        const changed = checked || name === '' || answerTo(now, name) !== answerTo(values, name)
        return changed ? { ...problem, changed } : problem
      }),
    )
  }, [touches])
  const touch = () => {
    if (problems.length > 0) setTouches((n) => n + 1)
  }
  const clear = () => {
    found.current = undefined
    setProblems([])
    setFailure(undefined)
  }

  const send = async ({ signal }: ButtonTask) => {
    const from = pressed.current ?? button.current
    const form = button.current?.form
    if (!form || !from) return
    sender.current = from
    // Focus leaves the field where Enter was pressed, so that it checks itself like any other.
    flushSync(() => from.focus())
    const values = new FormData(form, from)
    const wrong = unchecked(from) ? [] : problemsIn(form, { more: check?.(values), said: errors })
    setFailure(undefined)
    if (wrong.length > 0) {
      show(wrong, values)
      throw new Refused()
    }
    const accept = sending?.()
    let answer: FormErrors | undefined
    if (onSubmit) {
      try {
        answer = (await onSubmit(values, { signal })) ?? undefined
      } catch (error) {
        old.current = given
        throw error
      }
    } else {
      await new Promise<void>((done) => {
        act.current = { values, started: false, done }
      })
      answer = latest.current.given
      answered.current = asked(answer)
    }
    if (answer && isWrong(answer)) {
      show(problemsOf(form, answer), values)
      throw new Refused()
    }
    if (onSubmit) old.current = given
    accept?.()
    clear()
  }

  const run = onSubmit || typeof action === 'function' ? send : undefined

  /** Checks one part, and lets the next have its turn. */
  const pass = (form: HTMLFormElement, from: HTMLElement | null, now: FormPart) => {
    sender.current = from
    flushSync(() => from?.focus())
    const values = new FormData(form)
    const element = now.element ?? undefined
    const wrong = problemsIn(form, { more: now.check?.(values), said: errors, part: element })
    if (wrong.length > 0) return show(wrong, values)
    setFailure(undefined)
    // What is known to be wrong with other parts is still to be put right.
    const rest = problems.filter(({ target }) => target && !element?.contains(target))
    if (found.current) found.current.problems = rest
    setProblems(rest)
    now.pass()
  }

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    // A form in a dialog that this one opens is not this form.
    if (event.target !== event.currentTarget) return
    const { submitter } = event.nativeEvent
    const here = part?.(submitter)
    if (here) {
      event.preventDefault()
      pass(event.currentTarget, submitter, here)
      return
    }
    if (!run || (!onSubmit && submitter?.hasAttribute('formaction'))) {
      const form = event.currentTarget
      const values = new FormData(form, submitter)
      const wrong = unchecked(submitter)
        ? []
        : problemsIn(form, { more: check?.(values), said: errors })
      sender.current = submitter
      if (wrong.length === 0) {
        old.current = given
        return
      }
      event.preventDefault()
      show(wrong, values)
      return
    }
    event.preventDefault()
    // A press of its own button has started the work already. Every other way goes through it too.
    if (submitter !== button.current) {
      pressed.current = submitter
      button.current?.click()
      pressed.current = null
    }
    const now = act.current
    if (typeof action !== 'function' || !now || now.started) return
    now.started = true
    startActing(() => action(now.values))
  }

  const formProps: Omit<ComponentProps<'form'>, 'className'> = {
    ...rest,
    action,
    // Until scripts run, the browser checks the fields and says what is wrong.
    noValidate: noValidate || live,
    onSubmit: submit,
    onReset: (event) => {
      onReset?.(event)
      if (event.defaultPrevented || event.target !== event.currentTarget) return
      if (summary.current?.contains(document.activeElement)) button.current?.focus()
      clear()
    },
    onInput: (event) => {
      onInput?.(event)
      touch()
    },
    // A list that opens over the page gives no input event, but the focus comes back from it.
    onFocus: (event) => {
      onFocus?.(event)
      touch()
    },
    onBlur: (event) => {
      onBlur?.(event)
      touch()
    },
  }

  return {
    formProps,
    errors,
    problems,
    summary:
      problems.length > 0 ? (
        <Summary
          ref={summary}
          problems={problems}
          title={summaryTitle}
          changedLabel={changedLabel}
          reveal={reveal}
        />
      ) : null,
    failure: (
      <div className="dz-form-failure" aria-live="polite">
        {failure}
      </div>
    ),
    button: (
      <Button
        ref={button}
        type="submit"
        run={run}
        busyLabel={busyLabel}
        doneLabel={doneLabel}
        failedLabel={failedLabel}
        onRunError={(error) => {
          if (error instanceof Refused) return
          setFailure(failedMessage(error))
          ;(onSubmitError ?? reportError)(error)
        }}
      >
        {submitLabel}
      </Button>
    ),
  }
}
