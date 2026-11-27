import { pagesVisibles, plageAffichee } from '../utils/pagination'
import { IconChevronLeft, IconChevronRight, IconChevronsLeft, IconChevronsRight } from './Icons'

const TAILLES_DE_PAGE = [25, 50, 100]

const formatNombre = (n) => new Intl.NumberFormat('fr-FR').format(n)

function Pagination({ page, totalPages, onPageChange, pageSize, onPageSizeChange, total }) {
  if (total === 0) return null

  const { debut, fin } = plageAffichee(page, pageSize, total)
  const tailles = TAILLES_DE_PAGE.includes(pageSize) ? TAILLES_DE_PAGE : [...TAILLES_DE_PAGE, pageSize].sort((a, b) => a - b)

  return (
    <nav className="pager" aria-label="Pagination">
      <div className="pager-left">
        <span className="pager-info">
          <strong>{formatNombre(debut)}</strong> – <strong>{formatNombre(fin)}</strong> sur{' '}
          <strong>{formatNombre(total)}</strong>
        </span>
        <label className="pager-size">
          <span>Lignes par page</span>
          <select value={pageSize} onChange={(e) => onPageSizeChange(Number(e.target.value))}>
            {tailles.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>

      {totalPages > 1 && (
        <div className="pager-controls">
          <button
            type="button"
            className="pager-btn"
            disabled={page <= 1}
            onClick={() => onPageChange(1)}
            aria-label="Première page"
          >
            <IconChevronsLeft width={15} height={15} />
          </button>
          <button
            type="button"
            className="pager-btn"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Page précédente"
          >
            <IconChevronLeft width={15} height={15} />
          </button>

          {pagesVisibles(page, totalPages).map((p, i) =>
            p === '…' ? (
              <span key={`ellipse-${i}`} className="pager-ellipsis" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                className={`pager-btn pager-page${p === page ? ' active' : ''}`}
                onClick={() => onPageChange(p)}
                aria-label={`Page ${p}`}
                aria-current={p === page ? 'page' : undefined}
              >
                {p}
              </button>
            ),
          )}

          <button
            type="button"
            className="pager-btn"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Page suivante"
          >
            <IconChevronRight width={15} height={15} />
          </button>
          <button
            type="button"
            className="pager-btn"
            disabled={page >= totalPages}
            onClick={() => onPageChange(totalPages)}
            aria-label="Dernière page"
          >
            <IconChevronsRight width={15} height={15} />
          </button>
        </div>
      )}
    </nav>
  )
}

export default Pagination
