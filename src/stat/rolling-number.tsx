import { CountUp, type CountUpProps } from '../count-up'

export type RollingNumberProps = Omit<CountUpProps, 'duration'>

/** Digits roll to a new value one place at a time. It is read as one whole number. */
export function RollingNumber(props: RollingNumberProps) {
  return <CountUp {...props} duration={0} />
}
