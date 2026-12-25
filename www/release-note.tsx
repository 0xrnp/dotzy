import { NOT_YET, RELEASED } from './released'

/** Stands beside every install command. */
export const ReleaseNote = () => (RELEASED ? null : <p className="www-quiet">{NOT_YET}</p>)
