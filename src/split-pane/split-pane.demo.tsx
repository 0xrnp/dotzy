import type { Demo } from '../../site/demo'
import { SplitPane } from '.'

const files = ['date.ts', 'pdf.tsx', 'total.ts', 'a-file-with-a-rather-long-name.test.ts']

function SplitPaneDemo() {
  return (
    <div style={{ width: '100%', minWidth: 0, height: 360 }}>
      <SplitPane label="Resize the file list" defaultSize={28} min="120px" max={70} collapsible>
        <ul style={{ margin: 0, padding: 8, listStyle: 'none', overflowWrap: 'anywhere' }}>
          {files.map((file) => (
            <li key={file}>{file}</li>
          ))}
        </ul>
        <SplitPane
          direction="vertical"
          label="Resize the preview"
          defaultSize={60}
          min={20}
          max={80}
        >
          <div style={{ padding: 8 }}>
            Drag a divider, or focus it and use the arrow keys. Enter closes the list and opens it
            again.
          </div>
          <div style={{ padding: 8 }}>Preview</div>
        </SplitPane>
      </SplitPane>
    </div>
  )
}

export default {
  title: 'SplitPane',
  order: 80.5,
  wide: true,
  note: 'Two panes with a wire between them. Put one inside another for more.',
  code: '<SplitPane defaultSize={30} min="120px" collapsible>{list}{editor}</SplitPane>',
  Demo: SplitPaneDemo,
} satisfies Demo
