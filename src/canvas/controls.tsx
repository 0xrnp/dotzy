import { type ComponentPropsWithoutRef, use, useSyncExternalStore } from 'react'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { Toolbar, ToolbarButton } from '../toolbar'
import { CanvasContext } from './canvas'

export interface CanvasControlsProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'color'> {}

const subscribeToNothing = () => () => {}
const one = () => 1

/** Zoom out, zoom in, and how large everything is, which shows all of it when pressed. */
export function CanvasControls({ className, ...rest }: CanvasControlsProps) {
  const { stage, text } = use(CanvasContext) ?? {}
  const zoom = useSyncExternalStore(stage?.subscribe ?? subscribeToNothing, stage?.zoom ?? one, one)
  const size = zoom.toLocaleString(useLocale(), { style: 'percent' })
  if (!stage || !text) return null
  const { min, max } = stage.limits
  return (
    <div {...rest} className={className ? `dw-canvas-controls ${className}` : 'dw-canvas-controls'}>
      <Toolbar label={text.controls}>
        <ToolbarButton
          aria-label={text.zoomOut}
          disabled={zoom <= min}
          focusableWhenDisabled
          onClick={() => stage.zoomTo(stage.aim.zoom / 1.4)}
        >
          <Icon name="minus" />
        </ToolbarButton>
        <ToolbarButton
          className="dw-canvas-percent"
          aria-label={text.fit(size)}
          onClick={() => stage.fit()}
        >
          {size}
        </ToolbarButton>
        <ToolbarButton
          aria-label={text.zoomIn}
          disabled={zoom >= max}
          focusableWhenDisabled
          onClick={() => stage.zoomTo(stage.aim.zoom * 1.4)}
        >
          <Icon name="plus" />
        </ToolbarButton>
      </Toolbar>
    </div>
  )
}
