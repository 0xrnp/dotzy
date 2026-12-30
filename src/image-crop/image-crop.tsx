import { Field } from '@base-ui/react/field'
import {
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { Head, joined, Messages, useHeld } from '../field/parts'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { Skeleton } from '../skeleton'
import { type CropArea, clean, limitsOf, settle } from './area'
import { Frame } from './frame'
import './image-crop.css'

export interface ImageCropLabels {
  /** Names the control that moves the chosen part. */
  move: string
  topLeft: string
  topRight: string
  bottomLeft: string
  bottomRight: string
  /** Puts a place in words. Both are written as percent already. */
  place: (left: string, top: string) => string
  size: (width: string, height: string) => string
  loading: string
  /** Said when the picture cannot be loaded. */
  failed: string
  /** Said when `src` is empty. */
  empty: string
}

const LABELS: ImageCropLabels = {
  move: 'Chosen part',
  topLeft: 'Top left corner',
  topRight: 'Top right corner',
  bottomLeft: 'Bottom left corner',
  bottomRight: 'Bottom right corner',
  place: (left, top) => `left ${left}, top ${top}`,
  size: (width, height) => `${width} wide, ${height} high`,
  loading: 'Loading the picture',
  failed: 'This picture cannot be shown.',
  empty: 'No picture yet',
}

export interface ImageCropProps
  extends Omit<ComponentProps<'div'>, 'className' | 'children' | 'defaultValue'> {
  className?: string | undefined
  label: ReactNode
  /** The picture. It can be a file that was just chosen, with `URL.createObjectURL(file)`. */
  src: string
  /** What the picture shows. */
  alt: string
  /** Width for each part of the height, such as `1` or `16 / 9`. Any shape if left out. */
  aspect?: number | undefined
  /** Shows a circle, as for an avatar. The value is still the square around it. */
  round?: boolean | undefined
  /** How wide and high the part is at least, in pixels of the picture. */
  minSize?: number | undefined
  /** The chosen part, in shares of the picture. As large as it can be while it is `null`. */
  value?: CropArea | null | undefined
  defaultValue?: CropArea | null | undefined
  /**
   * Called as the part changes. Also once the picture is there, if there was no part before or it
   * did not fit, so that a preview shows the same. Set the value to `null` with a new picture.
   */
  onValueChange?: ((value: CropArea) => void) | undefined
  description?: ReactNode
  error?: string | undefined
  /** Without a picture that can be shown, a form is not sent. */
  required?: boolean | undefined
  requiredLabel?: ReactNode
  disabled?: boolean | undefined
  /** A form gets the value as JSON. */
  name?: string | undefined
  /** The `id` of a form elsewhere on the page. */
  form?: string | undefined
  labels?: Partial<ImageCropLabels> | undefined
}

/** A picture whose size is known. */
interface Measured {
  src: string
  width: number
  height: number
}

export function ImageCrop({
  label,
  className,
  src,
  alt,
  aspect,
  round = false,
  minSize = 0,
  value,
  defaultValue = null,
  onValueChange,
  description,
  error,
  required = false,
  requiredLabel = 'required',
  disabled = false,
  name,
  form,
  labels,
  'aria-describedby': describedBy,
  ...rest
}: ImageCropProps) {
  const text = { ...LABELS, ...labels }
  const live = useLive()
  const number = new Intl.NumberFormat(useLocale(), { style: 'percent' })

  const image = useRef<HTMLImageElement>(null)
  const [measured, setMeasured] = useState<Measured>()
  const [broken, setBroken] = useState<string>()
  const picture = measured?.src === src ? measured : undefined
  const state = !src ? 'empty' : picture ? 'ready' : broken === src ? 'failed' : 'loading'
  const measure = () => {
    const { naturalWidth: width = 0, naturalHeight: height = 0 } = image.current ?? {}
    if (width > 0 && height > 0) setMeasured({ src, width, height })
    else setBroken(src)
  }
  const look = useRef(measure)
  look.current = measure
  // It may have arrived before the scripts did, and then it says nothing any more.
  useEffect(() => {
    if (src && image.current?.complete) look.current()
  }, [src])

  const [held, setHeld, box] = useHeld<CropArea | null>(value, defaultValue)
  /** Someone is changing it now. */
  const [active, setActive] = useState(false)
  const [seen, setSeen] = useState(src)
  if (seen !== src) {
    setSeen(src)
    // The first address belongs to the part that was given with it.
    if (seen) setHeld(null)
    setActive(false)
  }
  const given = clean(held)
  const limits = picture && limitsOf(picture, aspect, minSize)
  const area = limits ? settle(given, limits) : given
  const written = area ? JSON.stringify(area) : ''
  const { input, changed } = useTell(written)

  // What is shown is what is sent, so the page hears of it, once for each picture and value.
  const before = given ? JSON.stringify(given) : ''
  const news = picture && area && before !== written ? `${before} ${written} ${src}` : ''
  const told = useRef('')
  const tell = useRef(() => {})
  tell.current = () => {
    if (area) onValueChange?.(area)
  }
  useEffect(() => {
    if (told.current === news) return
    told.current = news
    if (news) tell.current()
  }, [news])

  const place = useRef<HTMLDivElement>(null)
  const middle = area && [area.x + area.width / 2, area.y + area.height / 2]
  const reveal = useRef(() => {})
  reveal.current = () => {
    const box = place.current
    if (!box || !middle) return
    const [x = 0, y = 0] = middle
    box.scrollLeft = x * box.scrollWidth - box.clientWidth / 2
    box.scrollTop = y * box.scrollHeight - box.clientHeight / 2
  }
  // A very long picture scrolls, and begins where the chosen part is.
  useEffect(() => {
    if (picture) reveal.current()
  }, [picture])

  const change = (next: CropArea) => {
    if (JSON.stringify(next) === written) return
    changed()
    setHeld(next)
    onValueChange?.(next)
  }

  const [focused, setFocused] = useState(false)
  const frame = useRef<HTMLInputElement>(null)
  const labelId = useId()
  const requiredId = useId()
  const messagesId = useId()
  const message = disabled ? undefined : error || undefined

  return (
    <Field.Root
      role="group"
      aria-labelledby={labelId}
      {...rest}
      aria-describedby={joined(
        describedBy,
        required && requiredId,
        (description || message) && messagesId,
      )}
      className={className ? `dz-field dz-crop ${className}` : 'dz-field dz-crop'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={<span id={requiredId}>{requiredLabel}</span>}>
        <span id={labelId} className="dz-field-label">
          {label}
        </span>
      </Head>
      {/* The picture does not turn around on a page that reads from right to left. */}
      <div
        ref={place}
        dir="ltr"
        tabIndex={-1}
        className="dz-crop-place"
        data-state={live ? state : undefined}
        aria-busy={(live && state === 'loading') || undefined}
      >
        <div
          ref={box}
          className="dz-crop-stage"
          style={
            picture &&
            ({
              '--dz-crop-ratio': picture.width / picture.height,
              '--dz-crop-wide': `${picture.width}px`,
            } as CSSProperties)
          }
        >
          <div className="dz-crop-picture">
            {src ? (
              <img
                ref={image}
                src={src}
                alt={alt}
                draggable={false}
                onLoad={measure}
                onError={() => setBroken(src)}
              />
            ) : null}
            {picture && area ? (
              <div
                className="dz-crop-veil"
                data-round={round || undefined}
                style={{
                  left: `${area.x * 100}%`,
                  top: `${area.y * 100}%`,
                  width: `${area.width * 100}%`,
                  height: `${area.height * 100}%`,
                }}
              />
            ) : null}
          </div>
          {limits && area ? (
            <Frame
              key={src}
              ref={frame}
              area={area}
              limits={limits}
              words={text}
              percent={(share) => number.format(share)}
              round={round}
              disabled={disabled}
              wrong={Boolean(message)}
              held={active}
              focused={focused}
              onHold={setActive}
              onFocus={setFocused}
              onArea={change}
            />
          ) : null}
          {live && state === 'loading' ? <Skeleton className="dz-crop-wait" height="100%" /> : null}
          <HeldInput
            ref={input}
            name={name}
            form={form}
            disabled={disabled}
            required={required}
            value={required && state !== 'ready' ? '' : written}
            onFocus={() => (frame.current ?? place.current)?.focus()}
          />
        </div>
        <div role="status" className={state === 'loading' ? 'dz-hidden' : 'dz-crop-note'}>
          {live && state !== 'ready' ? text[state] : null}
        </div>
      </div>
      <div id={messagesId}>
        <Messages description={description} message={message} />
      </div>
    </Field.Root>
  )
}
