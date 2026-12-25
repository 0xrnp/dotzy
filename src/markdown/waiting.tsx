import { createContext, use } from 'react'

/** The numbers of the notes, by label. */
export const NoteNumbers = createContext<ReadonlyMap<string, number>>(new Map())

/** The mark of a note that has not come yet: its number, and nowhere to go. */
export const WaitingMark = ({ label }: { label: string }) => (
  <sup className="dz-mark">{use(NoteNumbers).get(label)}</sup>
)
