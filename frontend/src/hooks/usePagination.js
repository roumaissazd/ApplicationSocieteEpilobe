import { useEffect, useMemo, useState } from 'react'

export function usePagination(data, initialPageSize = 25) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(initialPageSize)

  useEffect(() => {
    setPage(1)
  }, [data.length, pageSize])

  const totalPages = Math.max(1, Math.ceil(data.length / pageSize))
  const currentPage = Math.min(page, totalPages)

  const pageData = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return data.slice(start, start + pageSize)
  }, [data, currentPage, pageSize])

  return {
    pageData,
    page: currentPage,
    setPage,
    pageSize,
    setPageSize,
    totalPages,
    total: data.length,
  }
}
