import { useEffect, useState } from 'react'
import type { Signal, WireGraphLink, WireGraphNode } from '../../src'

/** Seconds the battery lasts. */
const FULL = 12

/** Mains, a battery, and a name that needs one of them. */
export function usePower() {
  const [mains, setMains] = useState(true)
  const [battery, setBattery] = useState(true)
  const [charge, setCharge] = useState(FULL)

  const draining = !mains && battery && charge > 0
  const charging = mains && battery && charge < FULL
  useEffect(() => {
    if (!draining && !charging) return
    const timer = setInterval(
      () => setCharge((now) => (draining ? now - 1 : Math.min(FULL, now + 3))),
      1000,
    )
    return () => clearInterval(timer)
  }, [draining, charging])

  const dark = !mains && !draining
  const name: Signal = mains ? 'done' : dark ? 'idle' : 'strained'
  const nodes: WireGraphNode[] = [
    { id: 'mains', label: 'mains', signal: mains ? 'live' : 'failed', note: mains ? '' : 'cut' },
    battery
      ? {
          id: 'battery',
          label: 'battery',
          signal: draining ? 'strained' : charge === 0 ? 'down' : 'live',
          note: draining ? `${charge} s left` : charge === 0 ? 'empty' : charging ? 'charging' : '',
        }
      : { id: 'battery', label: 'battery', signal: 'failed', note: 'taken out' },
    {
      id: 'name',
      label: 'this name',
      signal: mains ? 'live' : dark ? 'down' : 'strained',
      note: dark ? 'dark' : '',
      disabled: true,
    },
  ]
  const links: WireGraphLink[] = [
    { from: 'mains', to: 'name', needs: 'any', signal: mains ? 'live' : 'failed' },
    {
      from: 'battery',
      to: 'name',
      needs: 'any',
      signal: draining ? 'strained' : battery && charge > 0 ? 'idle' : 'failed',
    },
  ]
  const words = dark
    ? 'Dark. Nothing was lost, because it was written down first. Put the mains back.'
    : draining
      ? `The mains are cut. The battery holds for ${FULL} seconds.`
      : battery
        ? 'My name runs on the mains, with a battery behind it. Press one to cut it.'
        : 'No battery now. One more cut and it goes dark.'

  return {
    name,
    nodes,
    links,
    words,
    dark,
    press: (id: string) => {
      if (id === 'mains') setMains(!mains)
      if (id === 'battery') setBattery(!battery)
    },
  }
}
