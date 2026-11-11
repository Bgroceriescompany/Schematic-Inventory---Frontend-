import { useEffect, useState } from 'react'

export function useListPagination(items, filterKey = '', pageSize = 10) {
  const [state, setState] = useState({ key: filterKey, page: 1 })
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const page = state.key === filterKey ? Math.min(state.page, totalPages) : 1
  useEffect(() => {
    setState(previous => previous.key === filterKey && previous.page === page
      ? previous : { key: filterKey, page })
  }, [filterKey, page])
  const setPage = next => setState({ key: filterKey, page: Math.max(1, Math.min(next, totalPages)) })
  const offset = (page - 1) * pageSize
  return { items: items.slice(offset, offset + pageSize), page, totalPages, total: items.length, offset, setPage }
}

export function ListPagination({ pagination, isKh = false }) {
  const { page, totalPages, total, offset, items, setPage } = pagination
  return (
    <nav aria-label="Table pagination" className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
      <span aria-live="polite">{isKh ? 'បង្ហាញ' : 'Showing'} {total ? offset + 1 : 0}–{offset + items.length} / {total}</span>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={page <= 1} onClick={() => setPage(page - 1)}>{isKh ? 'មុន' : 'Previous'}</button>
        <span>{isKh ? 'ទំព័រ' : 'Page'} {page} / {totalPages}</span>
        <button type="button" className="rounded-lg border px-3 py-2 disabled:opacity-40" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>{isKh ? 'បន្ទាប់' : 'Next'}</button>
      </div>
    </nav>
  )
}
