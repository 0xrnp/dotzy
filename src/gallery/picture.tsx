import { type ComponentPropsWithoutRef, useEffect, useRef, useState } from 'react'
import { Skeleton } from '../skeleton'

/** An image with dots in its place while it is on its way. */
export function Picture({ alt, ...rest }: ComponentPropsWithoutRef<'img'> & { alt: string }) {
  const image = useRef<HTMLImageElement>(null)
  const [waiting, setWaiting] = useState(false)
  // It may have arrived before the scripts did, and then it says nothing any more.
  useEffect(() => setWaiting(image.current?.complete === false), [])
  return (
    <>
      <img
        {...rest}
        ref={image}
        alt={alt}
        decoding="async"
        onLoad={() => setWaiting(false)}
        onError={() => setWaiting(false)}
      />
      {waiting ? <Skeleton className="dz-gallery-wait" height="100%" /> : null}
    </>
  )
}
