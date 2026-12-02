import { useEffect, useRef, useState } from 'react'

export function useConfirmDialog() {
  const [options, setOptions] = useState(null)
  const resolverRef = useRef(null)
  const confirmButtonRef = useRef(null)

  const confirm = ({ message, title = 'Bekräfta åtgärd', confirmLabel = 'Bekräfta', danger = false }) => {
    return new Promise(resolve => {
      resolverRef.current = resolve
      setOptions({ title, message, confirmLabel, danger })
    })
  }

  const close = result => {
    resolverRef.current?.(result)
    resolverRef.current = null
    setOptions(null)
  }

  useEffect(() => {
    if (!options) return
    confirmButtonRef.current?.focus()
    const handleKeyDown = event => {
      if (event.key === 'Escape') close(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [options])

  const dialog = options ? (
    <div className="portal-dialog-backdrop" onMouseDown={() => close(false)}>
      <section
        className="portal-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="portal-dialog-title"
        aria-describedby="portal-dialog-message"
        onMouseDown={event => event.stopPropagation()}
      >
        <h2 id="portal-dialog-title">{options.title}</h2>
        <p id="portal-dialog-message">{options.message}</p>
        <div className="portal-dialog-actions">
          <button type="button" className="portal-dialog-cancel" onClick={() => close(false)}>
            Avbryt
          </button>
          <button
            ref={confirmButtonRef}
            type="button"
            className={`portal-dialog-confirm${options.danger ? ' portal-dialog-confirm--danger' : ''}`}
            onClick={() => close(true)}
          >
            {options.confirmLabel}
          </button>
        </div>
      </section>
    </div>
  ) : null

  return { confirm, dialog }
}
