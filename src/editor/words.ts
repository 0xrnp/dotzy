export interface EditorLabels {
  toolbar: string
  bold: string
  italic: string
  strike: string
  code: string
  link: string
  address: string
  apply: string
  remove: string
  close: string
  badAddress: string
  style: string
  text: string
  heading1: string
  heading2: string
  heading3: string
  bullet: string
  ordered: string
  task: string
  quote: string
  codeBlock: string
  table: string
  rule: string
  picture: string
  rowAfter: string
  columnAfter: string
  deleteRow: string
  deleteColumn: string
  deleteTable: string
  undo: string
  redo: string
  /** Names the list that `/` opens. */
  blocks: string
  /** Said to a screen reader, because Tab indents in a list and a table. */
  leave: string
  noBlocks: string
  done: string
  addingPicture: string
  pictureFailed: string
  note: string
  tip: string
  important: string
  warning: string
  caution: string
}

export const WORDS: EditorLabels = {
  toolbar: 'Formatting',
  bold: 'Bold',
  italic: 'Italic',
  strike: 'Strikethrough',
  code: 'Code',
  link: 'Link',
  address: 'Address of the link',
  apply: 'Apply',
  remove: 'Remove',
  close: 'Close',
  badAddress: 'This address cannot be used',
  style: 'Block',
  text: 'Text',
  heading1: 'Heading 1',
  heading2: 'Heading 2',
  heading3: 'Heading 3',
  bullet: 'Bulleted list',
  ordered: 'Numbered list',
  task: 'Task list',
  quote: 'Quote',
  codeBlock: 'Code block',
  table: 'Table',
  rule: 'Divider',
  picture: 'Picture',
  rowAfter: 'Add a row below',
  columnAfter: 'Add a column after',
  deleteRow: 'Delete the row',
  deleteColumn: 'Delete the column',
  deleteTable: 'Delete the table',
  undo: 'Undo',
  redo: 'Redo',
  blocks: 'Blocks',
  leave: 'To leave the text, press Escape and then Tab',
  noBlocks: 'No block of that name',
  done: 'Done',
  addingPicture: 'Adding the picture',
  pictureFailed: 'The picture could not be added',
  note: 'Note',
  tip: 'Tip',
  important: 'Important',
  warning: 'Warning',
  caution: 'Caution',
}
