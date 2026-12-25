import { Component, type ReactNode } from 'react'

interface SafeProps {
  /** Another one tries again, and so do other children. */
  attempt: string
  fallback: ReactNode
  onError?: ((error: unknown) => void) | undefined
  children: ReactNode
}

interface SafeState {
  isBroken: boolean
  /** What it was that broke. */
  tried: { attempt: string; children: ReactNode } | null
}

/** What a model made can throw while it renders. That must not take the chat down with it. */
export class Safe extends Component<SafeProps, SafeState> {
  override state: SafeState = { isBroken: false, tried: null }
  /** The last error that the page heard of. */
  #told: string | null = null

  static getDerivedStateFromError(): SafeState {
    return { isBroken: true, tried: null }
  }

  static getDerivedStateFromProps(
    { attempt, children }: SafeProps,
    { isBroken, tried }: SafeState,
  ): SafeState | null {
    if (!isBroken) return null
    // The first render after an error remembers what it was an error of.
    if (!tried) return { isBroken, tried: { attempt, children } }
    if (tried.attempt === attempt && tried.children === children) return null
    return { isBroken: false, tried: null }
  }

  override componentDidUpdate() {
    if (!this.state.isBroken) this.#told = null
  }

  override componentDidCatch(error: unknown) {
    // A page that draws itself again when it hears of an error would hear of it for ever.
    const what = `${this.props.attempt} ${String(error)}`
    if (what === this.#told) return
    this.#told = what
    this.props.onError?.(error)
  }

  override render() {
    return this.state.isBroken ? this.props.fallback : this.props.children
  }
}
