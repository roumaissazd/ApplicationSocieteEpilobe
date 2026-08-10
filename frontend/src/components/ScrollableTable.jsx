import { useEffect, useRef, useState } from 'react'
import './ScrollableTable.css'

function ScrollableTable({ children }) {
  const containerRef = useRef(null)
  const [thumb, setThumb] = useState({ left: 0, width: 100 })
  const [scrollable, setScrollable] = useState(false)

  function updateThumb() {
    const el = containerRef.current
    if (!el) return
    const ratio = el.clientWidth / el.scrollWidth
    const width = Math.min(Math.max(ratio * 100, 8), 100)
    const maxScroll = el.scrollWidth - el.clientWidth
    const left = maxScroll > 0 ? (el.scrollLeft / maxScroll) * (100 - width) : 0
    setThumb({ left, width })
    setScrollable(maxScroll > 1)
  }

  useEffect(() => {
    updateThumb()
    const el = containerRef.current
    if (!el) return
    const onScroll = () => updateThumb()
    el.addEventListener('scroll', onScroll)
    window.addEventListener('resize', onScroll)
    const observer = new ResizeObserver(onScroll)
    observer.observe(el)
    return () => {
      el.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      observer.disconnect()
    }
  }, [])

  function scrollBy(amount) {
    const el = containerRef.current
    if (el) el.scrollLeft += amount
  }

  return (
    <div className="scroll-table-wrap">
      <div className="scroll-table-container" ref={containerRef}>
        {children}
      </div>
      <div className="scroll-table-bar" aria-hidden={!scrollable} style={{ visibility: scrollable ? 'visible' : 'hidden' }}>
        <button type="button" className="scroll-table-arrow" onClick={() => scrollBy(-220)} aria-label="Défiler à gauche">
          ◀
        </button>
        <div className="scroll-table-track">
          <div className="scroll-table-thumb" style={{ left: `${thumb.left}%`, width: `${thumb.width}%` }} />
        </div>
        <button type="button" className="scroll-table-arrow" onClick={() => scrollBy(220)} aria-label="Défiler à droite">
          ▶
        </button>
      </div>
    </div>
  )
}

export default ScrollableTable
