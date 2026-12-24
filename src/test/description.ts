/** What a screen reader says after the name, without what is hidden from it. */
export function descriptionOf(element: Element): string {
  const ids = element.getAttribute('aria-describedby')?.split(/\s+/) ?? []
  return ids
    .map((id) => {
      const copy = document.getElementById(id)?.cloneNode(true) as Element | undefined
      for (const hidden of copy?.querySelectorAll('[aria-hidden="true"]') ?? []) hidden.remove()
      return copy?.textContent ?? ''
    })
    .filter(Boolean)
    .join(' ')
}
