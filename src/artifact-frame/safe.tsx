import { Component, type ReactNode } from 'react'

interface SafeProps {
  /** Another one tries again. */
  attempt: string
  fallback: ReactNode
  onError?: ((error: unknown) => void) | undefined
  children: ReactNode
}

/** What a model made can throw while it renders. That must not take the chat down with it. */
export class Safe extends Component<SafeProps, { broken: string | null }> {
  override state = { broken: null }

  static getDerivedStateFromError() {
    return { broken: '' }
  }

  static getDerivedStateFromProps(
    { attempt }: SafeProps,
    { broken }: { broken: string | null },
  ): { broken: string | null } | null {
    if (broken === null || broken === attempt) return null
    // The first render after an error remembers what it was an error of.
    return { broken: broken === '' ? attempt : null }
  }

  override componentDidCatch(error: unknown) {
    this.props.onError?.(error)
  }

  override render() {
    return this.state.broken === null ? this.props.children : this.props.fallback
  }
}
