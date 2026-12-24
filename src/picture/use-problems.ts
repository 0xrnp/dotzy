import { useEffect } from 'react'
import { inDevelopment } from '../look/dev'

/** Names in a list that are not known, each with where it was found. */
export const unknown = (
  names: readonly (string | number | null | undefined)[],
  known: ReadonlySet<string>,
  where: string,
): string[] =>
  names.flatMap((name) =>
    name === null || name === undefined || known.has(String(name))
      ? []
      : [`${where} "${name}" does not exist`],
  )

/** Names that are used more than once. */
export const repeated = (names: readonly string[]): string[] =>
  [...new Set(names.filter((name, i) => names.indexOf(name) !== i))].map(
    (name) => `there is more than one "${name}", so give each an id of its own`,
  )

/**
 * Tells a developer which frame is wrong, because types cannot check that an id exists. A picture
 * leaves out what it does not know, and an explanation with a gap teaches something wrong.
 */
export function useProblems<F>(
  component: string,
  frames: readonly F[],
  find: (frame: F) => readonly string[],
): void {
  const found = inDevelopment()
    ? frames.flatMap((frame, i) => find(frame).map((problem) => `frame ${i}: ${problem}`))
    : []
  const problems = JSON.stringify(found)
  useEffect(() => {
    for (const problem of JSON.parse(problems) as string[])
      console.warn(`${component}: ${problem}.`)
  }, [component, problems])
}
