import { useState } from 'react'
import type { Demo } from '../../site/demo'
import type { RenderLink } from '../link'
import { plainLink } from '../link/link'
import { Toolbar, ToolbarButton, ToolbarGroup, ToolbarLink, ToolbarToggle } from '.'

const stay: RenderLink = (props) =>
  plainLink({
    ...props,
    onClick: (event) => {
      props.onClick?.(event)
      event.preventDefault()
    },
  })

function ToolbarDemo() {
  const [last, setLast] = useState('nothing yet')
  return (
    <>
      <Toolbar label="Text">
        <ToolbarGroup label="Style">
          <ToolbarToggle defaultPressed>bold</ToolbarToggle>
          <ToolbarToggle>italic</ToolbarToggle>
        </ToolbarGroup>
        <ToolbarGroup label="History">
          <ToolbarButton onClick={() => setLast('undo')}>undo</ToolbarButton>
          <ToolbarButton disabled>redo</ToolbarButton>
        </ToolbarGroup>
        <ToolbarGroup label="Views">
          <ToolbarLink href="#/bar/editor" renderLink={stay} current>
            editor
          </ToolbarLink>
          <ToolbarLink href="#/bar/history" renderLink={stay}>
            version history
          </ToolbarLink>
        </ToolbarGroup>
      </Toolbar>
      <p>pressed: {last}</p>
    </>
  )
}

export default {
  title: 'Toolbar',
  order: 66,
  note: 'Buttons, toggles and links behind one Tab stop, with arrows inside.',
  code: '<Toolbar label="Text"><ToolbarGroup><ToolbarToggle>bold</ToolbarToggle></ToolbarGroup></Toolbar>',
  Demo: ToolbarDemo,
} satisfies Demo
