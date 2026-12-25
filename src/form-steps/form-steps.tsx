import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '../button'
import type { FormErrors } from '../form/problems'
import { type FormWork, useForm } from '../form/use-form'
import { useLive } from '../look/use-live'
import { type Step, type StepState, Steps } from '../steps'
import './form-steps.css'

export interface FormStep {
  id: string
  /** Short, for the list of steps. */
  label: ReactNode
  /** Heads the step. The `label` if left out. */
  title?: ReactNode
  description?: ReactNode
  /** The fields. As a function it gets what is wrong by field name, for the `error` of each. */
  children?: ReactNode | ((errors: FormErrors) => ReactNode)
  /** Runs when the step is left for the next one. For what is about several fields. */
  check?: ((values: FormData) => FormErrors | undefined) | undefined
}

export interface FormStepsProps extends FormWork {
  className?: string | undefined
  /** Name of the list of steps. */
  label: string
  /** The parts of the form, in order. All of them stay on the page, and one is shown. */
  steps: readonly FormStep[]
  /** The `id` of the step to show, when the page keeps it, such as in the address. */
  step?: string | undefined
  defaultStep?: string | undefined
  /** Called with the `id` of the step to go to. */
  onStepChange?: ((step: string) => void) | undefined
  /** Lets the browser ask before the page is left with something in it that was not sent. */
  askBeforeLeaving?: boolean | undefined
  headingLevel?: 2 | 3 | 4 | undefined
  nextLabel?: ReactNode
  backLabel?: ReactNode
  /** Read out before the title of a step. */
  placeText?: ((at: number, count: number) => string) | undefined
  /** How each step stands, under its name. */
  stateLabels?: Partial<Record<StepState, string>> | undefined
}

const STATES = { done: 'done', running: 'now', waiting: 'later', failed: 'to put right' }
const PART = 'data-form-step'
/** A second press this soon was meant for the button that was there before. */
const DOUBLE_PRESS = 500

/** Without those that are not set, or one of them would hide what an earlier check has found. */
const together = (all: readonly (FormErrors | undefined)[]): FormErrors =>
  Object.fromEntries(
    all.flatMap((errors) => Object.entries(errors ?? {}).filter(([, message]) => message)),
  )

/** What a form would send, as one text. */
const textOf = (form: HTMLFormElement) =>
  JSON.stringify(
    [...new FormData(form)].map(([name, value]) =>
      typeof value === 'string' ? [name, value] : [name, value.name, value.size],
    ),
  )

const stepOf = (target: Element | undefined) =>
  target?.closest(`[${PART}]`)?.getAttribute(PART) ?? undefined

export function FormSteps({
  className,
  label,
  steps,
  step: given,
  defaultStep,
  onStepChange,
  askBeforeLeaving = true,
  headingLevel = 3,
  nextLabel = 'Next',
  backLabel = 'Back',
  placeText = (at, count) => `Step ${at} of ${count}`,
  stateLabels,
  actions,
  check,
  onInput,
  ...work
}: FormStepsProps) {
  const live = useLive()
  const [held, setHeld] = useState(defaultStep)
  const at = Math.max(
    0,
    steps.findIndex(({ id }) => id === (given ?? held)),
  )
  const current = steps[at]
  const id = current?.id
  const last = at >= steps.length - 1

  const box = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const parts = () => [...(box.current?.querySelectorAll<HTMLElement>(`[${PART}]`) ?? [])]
  const partOf = (step: string | undefined) => parts().find((one) => stepOf(one) === step) ?? null

  const go = (to: string | undefined) => {
    if (to === undefined || to === id) return
    setHeld(to)
    onStepChange?.(to)
  }

  // Counts, so that what is typed while an earlier state is on its way is not taken as sent.
  const typed = useRef(0)
  const [touched, setTouched] = useState(0)
  const [sent, setSent] = useState(0)
  // A choice in a list that opens over the page gives no input event, but the focus comes back.
  const seen = useRef<string>(undefined)
  const [looks, setLooks] = useState(0)
  const look = () => setLooks((n) => n + 1)
  useEffect(() => {
    const form = box.current?.closest('form')
    if (!form) return
    const now = textOf(form)
    if (looks > 0 && seen.current !== undefined && seen.current !== now) {
      typed.current += 1
      setTouched(typed.current)
    }
    seen.current = now
  }, [looks])
  const unsent = askBeforeLeaving && touched > sent
  useEffect(() => {
    if (!unsent) return
    const ask = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [unsent])

  const { formProps, errors, problems, summary, failure, button } = useForm(
    {
      ...work,
      check: (values) => together([...steps.map((step) => step.check?.(values)), check?.(values)]),
      onInput: (event) => {
        onInput?.(event)
        // A search in a list that opens over the page is no answer.
        if (!event.currentTarget.contains(event.target as Node)) return
        typed.current += 1
        setTouched(typed.current)
      },
    },
    {
      part: (submitter) =>
        // Any other button, such as one for a draft, sends all of it.
        last || (submitter && submitter !== next.current)
          ? undefined
          : { element: partOf(id), check: current?.check, pass: () => go(steps[at + 1]?.id) },
      reveal: (target) => flushSync(() => go(stepOf(target))),
      sending: () => {
        const now = typed.current
        return () => setSent(now)
      },
    },
  )

  const shown = useRef(id)
  const shownAt = useRef(Number.NEGATIVE_INFINITY)
  const [moved, setMoved] = useState<'on' | 'back'>()
  const [before, setBefore] = useState(at)
  if (before !== at) {
    setBefore(at)
    setMoved(at > before ? 'on' : 'back')
  }
  const focusTitle = useCallback(() => {
    const form = box.current?.closest('form')
    const { activeElement } = document
    // Whoever is somewhere else on the page stays there.
    if (activeElement && activeElement !== document.body && !form?.contains(activeElement)) return
    box.current?.querySelector<HTMLElement>(`[${PART}]:not([hidden]) .dw-form-steps-title`)?.focus()
  }, [])
  useEffect(() => {
    if (shown.current === id) return
    shown.current = id
    shownAt.current = performance.now()
    focusTitle()
  }, [id, focusTitle])

  const wrong = new Set(
    problems.filter(({ changed }) => !changed).map(({ target }) => stepOf(target)),
  )
  const stateOf = (step: FormStep, i: number): StepState => {
    if (wrong.has(step.id)) return 'failed'
    return i === at ? 'running' : i < at ? 'done' : 'waiting'
  }
  const items: Step[] = steps.map((step, i) => ({
    id: step.id,
    state: stateOf(step, i),
    label:
      i < at || (wrong.has(step.id) && i !== at) ? (
        <button type="button" className="dw-form-steps-go" onClick={() => go(step.id)}>
          {step.label}
        </button>
      ) : (
        step.label
      ),
  }))
  const Title = `h${headingLevel}` as const

  return (
    <form
      {...formProps}
      className={className ? `dw-form dw-form-steps ${className}` : 'dw-form dw-form-steps'}
      onClickCapture={(event) => {
        formProps.onClickCapture?.(event)
        const isSubmit = event.target instanceof Element && event.target.closest('[type="submit"]')
        if (isSubmit && performance.now() - shownAt.current < DOUBLE_PRESS) event.preventDefault()
      }}
      onReset={(event) => {
        formProps.onReset?.(event)
        if (event.defaultPrevented || event.target !== event.currentTarget) return
        setSent(typed.current)
        seen.current = undefined
        go(steps[0]?.id)
      }}
      onFocus={(event) => {
        formProps.onFocus?.(event)
        look()
      }}
      onSubmit={(event) => {
        formProps.onSubmit?.(event)
        // It goes to another page now, and takes everything along.
        if (!event.defaultPrevented) setSent(typed.current)
      }}
    >
      <Steps
        className="dw-form-steps-list"
        label={label}
        items={items}
        stateLabels={{ ...STATES, ...stateLabels }}
      />
      {summary}
      <div ref={box} className="dw-form-steps-parts">
        {steps.map((step, i) => (
          <section
            key={step.id}
            {...{ [PART]: step.id }}
            className="dw-form-steps-part"
            data-moved={i === at ? moved : undefined}
            // The others stay on the page, with everything in them.
            hidden={i !== at}
          >
            <Title tabIndex={-1} className="dw-form-steps-title">
              <span className="dw-hidden">{placeText(i + 1, steps.length)}: </span>
              {step.title ?? step.label}
            </Title>
            {step.description ? (
              <p className="dw-form-steps-description">{step.description}</p>
            ) : null}
            {typeof step.children === 'function' ? step.children(errors) : step.children}
          </section>
        ))}
      </div>
      <div className="dw-form-end">
        {failure}
        {last ? null : (
          <Button ref={next} type={live ? 'submit' : 'button'} className="dw-form-steps-next">
            {nextLabel}
          </Button>
        )}
        {/* Stays, so that going back does not stop what is being sent. */}
        <div className="dw-form-steps-send" hidden={!last}>
          {button}
        </div>
        {at > 0 ? (
          <Button variant="quiet" onClick={() => go(steps[at - 1]?.id)}>
            {backLabel}
          </Button>
        ) : null}
        {actions}
      </div>
    </form>
  )
}
