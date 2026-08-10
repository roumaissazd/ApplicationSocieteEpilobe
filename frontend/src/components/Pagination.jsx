function Pagination({ page, totalPages, onPageChange, pageSize, onPageSizeChange, total }) {
  if (total === 0) return null

  return (
    <div className="pagination-bar">
      <div className="pagination-info">
        {total} résultat(s) — page {page}/{totalPages}
      </div>
      <div className="pagination-controls">
        <select
          className="form-select"
          value={pageSize}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
        >
          <option value={25}>25 / page</option>
          <option value={50}>50 / page</option>
          <option value={100}>100 / page</option>
        </select>
        <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => onPageChange(1)}>
          «
        </button>
        <button type="button" className="btn btn-secondary" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          ‹
        </button>
        <span className="pagination-current">{page} / {totalPages}</span>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          ›
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={page >= totalPages}
          onClick={() => onPageChange(totalPages)}
        >
          »
        </button>
      </div>
    </div>
  )
}

export default Pagination
