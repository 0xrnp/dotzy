import { Toast } from '@base-ui/react/toast'
import {
  type ComponentPropsWithoutRef,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { Signal } from '../engine/signal'
import { useDotwork } from '../look/provider'
import { Wire } from '../wire'
import './toast.css'

export interface ToastOptions {
  title: ReactNode
  description?: ReactNode
  /** `failed` and `down` stay until closed and are announced at once. */
  signal?: Signal | undefined
  /** Pressing it calls `onPress` and closes the toast. */
  action?: { label: ReactNode; onPress: () => void } | undefined
  /** Milliseconds on screen. 0 stays until closed. Failures ignore it. */
  duration?: number | undefined
}

/** Shows a toast and returns a function that closes it. */
export type ShowToast = (options: ToastOptions) => () => void

export interface ToastsProps extends Omit<ComponentPropsWithoutRef<'div'>, 'className'> {
  children: ReactNode
  className?: string | undefined
  /** Name of the region the toasts appear in. F6 moves focus to it. */
  label?: string | undefined
  closeLabel?: string | undefined
  /** Read before the title, for people who cannot see the wire. */
  signalLabels?: Partial<Record<Signal, string>> | undefined
  /** Default time on screen, in milliseconds. */
  duration?: number | undefined
  /** How many show at once. Older ones wait, with their time stopped. */
  limit?: number | undefined
}

interface Data {
  signal: Signal
  duration: number
}

type Manager = ReturnType<typeof Toast.useToastManager<Data>>
type Api = Pick<Manager, 'add' | 'close'>

const Context = createContext<ShowToast | null>(null)
const SIGNAL_LABELS: Partial<Record<Signal, string>> = {
  failed: 'Failed',
  down: 'Failed',
  strained: 'Warning',
}
const WIRE = { taper: false, swell: 0.5, sag: 4, gap: 6, every: 60 } as const
const isFailure = (signal: Signal) => signal === 'failed' || signal === 'down'

export function useToast(): ShowToast {
  const show = useContext(Context)
  if (!show) throw new Error('useToast needs <Toasts> above it')
  return show
}

export function Toasts({ children, duration = 5000, limit = 3, ...rest }: ToastsProps) {
  const api = useRef<Api | null>(null)

  const show = useCallback<ShowToast>(
    ({ title, description, signal = 'idle', action, duration: own }) => {
      const manager = api.current
      if (!manager) return () => {}
      const failure = isFailure(signal)
      const id: string = manager.add({
        title,
        description,
        priority: failure ? 'high' : 'low',
        // The countdown below is the only timer, so the wire cannot drift from it.
        timeout: 0,
        data: { signal, duration: failure ? 0 : (own ?? duration) },
        ...(action && {
          actionProps: {
            children: action.label,
            onClick: () => {
              action.onPress()
              manager.close(id)
            },
          },
        }),
      })
      return () => manager.close(id)
    },
    [duration],
  )

  return (
    <Toast.Provider limit={limit}>
      {/* Before the children, so a toast shown from their first effect is not lost. */}
      <Bridge api={api} />
      <Context value={show}>{children}</Context>
      <Stack {...rest} />
    </Toast.Provider>
  )
}

function Bridge({ api }: { api: { current: Api | null } }) {
  const { add, close } = Toast.useToastManager<Data>()
  useLayoutEffect(() => {
    api.current = { add, close }
  }, [api, add, close])
  return null
}

function useWindowFocused() {
  const [focused, setFocused] = useState(true)
  useEffect(() => {
    const blur = () => setFocused(false)
    const focus = () => setFocused(true)
    window.addEventListener('blur', blur)
    window.addEventListener('focus', focus)
    return () => {
      window.removeEventListener('blur', blur)
      window.removeEventListener('focus', focus)
    }
  }, [])
  return focused
}

function Stack({
  className,
  label = 'Notifications',
  closeLabel = 'Close',
  signalLabels,
  ...rest
}: Omit<ToastsProps, 'children' | 'duration' | 'limit'>) {
  const { toasts, close } = Toast.useToastManager<Data>()
  const { portal } = useDotwork()
  const windowFocused = useWindowFocused()
  const labels = { ...SIGNAL_LABELS, ...signalLabels }

  return (
    <Toast.Portal container={portal}>
      <Toast.Viewport
        {...rest}
        aria-label={label}
        className={className ? `dw-toasts ${className}` : 'dw-toasts'}
      >
        {toasts.map((toast) => {
          const { signal = 'idle', duration = 0 } = toast.data ?? {}
          const spoken = labels[signal]
          return (
            <Toast.Root key={toast.id} toast={toast} className="dw-toast" data-signal={signal}>
              <div className="dw-toast-clip">
                <Toast.Content
                  className="dw-toast-card"
                  render={(props, state) => (
                    <div {...props}>
                      <div className="dw-toast-text">
                        <Toast.Title className="dw-toast-title">
                          {spoken ? <span className="dw-hidden">{spoken}: </span> : null}
                          {toast.title}
                        </Toast.Title>
                        <Toast.Description className="dw-toast-description" />
                      </div>
                      <div className="dw-toast-actions">
                        <Toast.Action className="dw-toast-button dw-toast-action" />
                        {/* Base UI hides this from screen readers until the stack is hovered. */}
                        <Toast.Close className="dw-toast-button" aria-hidden={false}>
                          {closeLabel}
                        </Toast.Close>
                      </div>
                      <Countdown
                        signal={signal}
                        duration={duration}
                        paused={state.expanded || !windowFocused || toast.limited === true}
                        stopped={toast.transitionStatus === 'ending'}
                        onEnd={() => close(toast.id)}
                      />
                    </div>
                  )}
                />
              </div>
            </Toast.Root>
          )
        })}
      </Toast.Viewport>
    </Toast.Portal>
  )
}

interface CountdownProps {
  signal: Signal
  duration: number
  paused: boolean
  stopped: boolean
  onEnd: () => void
}

/** Owns the time left, and draws the same number it counts. */
function Countdown({ signal, duration, paused, stopped, onEnd }: CountdownProps) {
  const { motion } = useDotwork()
  const timed = duration > 0
  const left = useRef(duration)
  const end = useRef(onEnd)
  end.current = onEnd
  const [shown, setShown] = useState(duration)

  useEffect(() => {
    if (!timed || stopped || paused) return
    const from = left.current
    const started = Date.now()
    const remaining = () => Math.max(0, from - (Date.now() - started))
    const timer = setTimeout(() => end.current(), from)
    // The wire is told where to be, not how fast to go, so it cannot drift from the timer.
    const tick = setInterval(() => setShown(remaining()), motion === 'off' ? 1000 : 100)
    return () => {
      clearTimeout(timer)
      clearInterval(tick)
      left.current = remaining()
      setShown(left.current)
    }
  }, [timed, paused, stopped, motion])

  return (
    <Wire
      className="dw-toast-wire"
      signal={timed && signal !== 'strained' ? 'idle' : signal}
      value={timed ? shown / duration : undefined}
      options={WIRE}
    />
  )
}
