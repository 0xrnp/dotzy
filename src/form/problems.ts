/** What is wrong, by the `name` of a field. */
export type FormErrors = Readonly<Record<string, string | undefined>>

export interface Problem {
  /** Empty for a field that has none. */
  name: string
  message: string
  /** Empty until the page has scripts, and for a message about no field in particular. */
  label: string
  /** Where to go to put it right. */
  target?: HTMLElement | undefined
  /** Its value has changed since, and nothing is known to be wrong with it any more. */
  changed?: boolean | undefined
}

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLButtonElement

const LABEL = '.dw-field-label, legend, label'
const CAN_FOCUS =
  ':is(input, select, textarea, button, [tabindex]):not([tabindex="-1"], [type="hidden"], [aria-hidden="true"], :disabled)'

const isControl = (element: Element): element is Control =>
  element instanceof HTMLInputElement ||
  element instanceof HTMLSelectElement ||
  element instanceof HTMLTextAreaElement ||
  element instanceof HTMLButtonElement

/** The part of a page that belongs to one field: the nearest that has a label. */
function boxOf(part: Element, siblings: readonly Control[]): Element {
  // One of several, such as a radio button, has a label of its own. The question is around it.
  const one = isControl(part) && siblings.filter(({ name }) => name === part.name).length > 1
  const group =
    one && part.name ? part.closest('[role="radiogroup"], [role="group"], fieldset') : null
  for (let box = group ?? part.parentElement; box; box = box.parentElement) {
    if (box instanceof HTMLFormElement) break
    if (box.querySelector(LABEL)) return box
  }
  return part
}

function labelIn(box: Element, target: Element | null): string {
  const named = target?.getAttribute('aria-labelledby')?.split(/\s+/) ?? []
  const text =
    box.querySelector('.dw-field-label')?.textContent ||
    named.map((id) => document.getElementById(id)?.textContent ?? '').join(' ') ||
    box.querySelector(LABEL)?.textContent ||
    target?.getAttribute('aria-label') ||
    ''
  return text.trim()
}

const controlsIn = (form: HTMLFormElement): Control[] => [...form.elements].filter(isControl)

const inPageOrder = ({ target: a }: Problem, { target: b }: Problem) => {
  if (!a || !b) return Number(Boolean(a)) - Number(Boolean(b))
  return a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
}

/** Collects one problem for each field, in the order of the page. */
function collect(form: HTMLFormElement) {
  const controls = controlsIn(form)
  const found = new Map<Element, Problem>()
  const elsewhere: Problem[] = []
  const nameIn = (box: Element) =>
    controls.find((control) => control.name && box.contains(control))?.name ?? ''
  const add = (from: Element, message: string) => {
    const box = boxOf(from, controls)
    if (found.has(box)) return
    const target =
      isControl(from) && from.matches(CAN_FOCUS) ? from : box.querySelector<HTMLElement>(CAN_FOCUS)
    const label = labelIn(box, target)
    found.set(box, { name: nameIn(box), message, label, target: target ?? undefined })
  }
  const addNamed = (errors: FormErrors) => {
    for (const [name, message] of Object.entries(errors)) {
      if (!message) continue
      const control = controls.find((one) => one.name === name)
      if (control) add(control, message)
      else elsewhere.push({ name, message, label: '' })
    }
  }
  const all = () => [...elsewhere, ...[...found.values()].sort(inPageOrder)]
  return { controls, nameIn, add, addNamed, all }
}

/** Messages from elsewhere, with the fields they are about. */
export function problemsOf(form: HTMLFormElement, errors: FormErrors): Problem[] {
  const { addNamed, all } = collect(form)
  addNamed(errors)
  return all()
}

export interface Known {
  /** From a check of the whole form. */
  more?: FormErrors | undefined
  /** What the form has said before. It is still beside the fields, and no reason to stop again. */
  said?: FormErrors | undefined
  /** Only this part of the form. */
  part?: Element | undefined
}

/** All that is wrong now: what fields say about themselves, what the browser finds, and `more`. */
export function problemsIn(
  form: HTMLFormElement,
  { more = {}, said = {}, part = form }: Known = {},
): Problem[] {
  const { controls, nameIn, add, addNamed, all } = collect(form)
  for (const note of part.querySelectorAll('.dw-field-error')) {
    const message = note.textContent ?? ''
    if (message && said[nameIn(boxOf(note, controls))] !== message) add(note, message)
  }
  for (const control of controls) {
    if (part.contains(control) && control.willValidate && !control.validity.valid) {
      add(control, control.validationMessage)
    }
  }
  addNamed(more)
  return all()
}

/** As one text, to see whether a value has changed. */
export const answerTo = (values: FormData, name: string) =>
  JSON.stringify(
    values.getAll(name).map((one) => (typeof one === 'string' ? one : [one.name, one.size])),
  )
