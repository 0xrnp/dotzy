import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Pagination } from '.'

function PaginationDemo() {
  const [page, setPage] = useState(1)
  const [unknown, setUnknown] = useState(3)
  return (
    <>
      <Pagination page={page} pageCount={24} onPageChange={setPage} />
      <Pagination
        label="Results, total not known"
        page={unknown}
        hasNext={unknown < 6}
        onPageChange={setUnknown}
      />
      <Pagination label="A single page" page={1} pageCount={1} />
    </>
  )
}

export default {
  title: 'Pagination',
  order: 62,
  note: 'The buttons stay where they are while you page. It works with a known total or only a "next".',
  code: '<Pagination page={page} pageCount={24} onPageChange={setPage} />',
  Demo: PaginationDemo,
} satisfies Demo
