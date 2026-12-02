export function LoadingIndicator({ className = '' }) {
  return (
    <p className={`portal-loading${className ? ` ${className}` : ''}`} role="status" aria-live="polite">
      Loading...
    </p>
  )
}

export function ErrorMessage({ children, className = '' }) {
  if (!children) return null

  return (
    <p className={`portal-error${className ? ` ${className}` : ''}`} role="alert">
      {children}
    </p>
  )
}
