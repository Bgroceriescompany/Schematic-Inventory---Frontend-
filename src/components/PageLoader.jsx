/**
 * PageLoader — full-page shimmer skeleton + spinner shown while live data loads.
 * Used by every admin and customer page that fetches from the backend.
 * Adapts dynamically to Dark Mode and Light Mode.
 *
 * Props:
 *   loading   {boolean}  — show the loader while true, fade out on false
 *   children  {node}     — actual page content, rendered (hidden) beneath
 *   variant   {'admin'|'shop'} — color theme
 *   rows      {number}   — number of skeleton rows (default 5)
 *   message   {string}   — optional text under the spinner
 */
import { createContext, useContext, useEffect, useState } from 'react'
import { useTheme } from '../context/ThemeContext'

export const PageLoaderContext = createContext({ isParentLoading: false })

export const PageLoader = ({ loading, children, variant = 'admin', rows = 5, message }) => {
  const parentLoader = useContext(PageLoaderContext)

  // Keep the overlay mounted briefly after loading=false so the fade plays
  const [visible, setVisible] = useState(loading)
  const [fading, setFading] = useState(false)

  // Detect dark vs light mode safely from ThemeContext or DOM
  let isDark = true
  try {
    const themeCtx = useTheme()
    if (themeCtx && typeof themeCtx.isDark === 'boolean') {
      isDark = themeCtx.isDark
    } else if (themeCtx && themeCtx.theme) {
      isDark = themeCtx.theme === 'dark'
    }
  } catch {
    if (typeof document !== 'undefined') {
      isDark =
        document.documentElement.classList.contains('dark') ||
        document.documentElement.getAttribute('data-theme') !== 'light'
    }
  }

  useEffect(() => {
    if (!loading && visible) {
      setFading(true)
      const t = setTimeout(() => {
        setFading(false)
        setVisible(false)
      }, 350)
      return () => clearTimeout(t)
    }
    if (loading && !visible) {
      setVisible(true)
      setFading(false)
    }
  }, [loading, visible])

  const isAdmin = variant === 'admin'
  const green = 'var(--primary)'
  const orange = 'var(--accent)'
  const accent = isAdmin ? green : orange

  // If a parent PageLoader is already actively showing its overlay over this subtree,
  // suppress child overlay to avoid duplicate nested spinners
  const suppressOverlay = Boolean(parentLoader?.isParentLoading && children)

  return (
    <PageLoaderContext.Provider value={{ isParentLoading: visible }}>
      <div
        className="page-loader-wrapper"
        style={{
          position: 'relative',
          width: '100%',
          minHeight: visible ? (children ? '320px' : '420px') : undefined,
        }}
      >
        {/* Overlay */}
        {visible && !suppressOverlay && (
          <div
            className={`page-loader-overlay ${isDark ? 'is-dark' : 'is-light'}`}
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 30,
              opacity: fading ? 0 : 1,
              transition: 'opacity 350ms cubic-bezier(0.16, 1, 0.3, 1)',
              background: isDark
                ? (isAdmin ? '#0f172a' : '#1e293b')
                : '#ffffff',
              borderRadius: '16px',
              border: isDark ? '1px solid rgba(51, 65, 85, 0.45)' : '1px solid #e2e8f0',
              boxShadow: isDark
                ? '0 20px 25px -5px rgba(0, 0, 0, 0.4)'
                : '0 10px 25px -5px rgba(15, 23, 42, 0.06), 0 4px 6px -4px rgba(15, 23, 42, 0.04)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'flex-start',
              padding: '32px 24px',
              gap: '24px',
              overflowY: 'hidden',
            }}
          >
            {/* Spinner */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '12px',
                paddingTop: '16px',
              }}
            >
              <div
                style={{
                  position: 'relative',
                  width: '48px',
                  height: '48px',
                  filter: isDark
                    ? `drop-shadow(0 0 12px color-mix(in srgb, ${accent} 20%, transparent))`
                    : `drop-shadow(0 0 8px color-mix(in srgb, ${accent} 15%, transparent))`,
                }}
              >
                {/* Outer ring */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: '50%',
                    border: `3px solid ${isDark ? `color-mix(in srgb, ${accent} 13%, transparent)` : `color-mix(in srgb, ${accent} 19%, transparent)`}`,
                  }}
                />
                {/* Spinning arc */}
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    borderRadius: '50%',
                    border: '3px solid transparent',
                    borderTopColor: accent,
                    animation: 'pl-spin 0.7s cubic-bezier(0.4, 0, 0.2, 1) infinite',
                  }}
                />
                {/* B logo center */}
                <div
                  style={{
                    position: 'absolute',
                    inset: '10px',
                    borderRadius: '50%',
                    background: isDark ? `color-mix(in srgb, ${accent} 9%, transparent)` : `color-mix(in srgb, ${accent} 8%, transparent)`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '13px',
                    fontWeight: 900,
                    color: accent,
                    fontFamily: "'Montserrat', 'Kantumruy Pro', sans-serif",
                  }}
                >
                  B
                </div>
              </div>
              {message && (
                <p
                  style={{
                    color: isDark ? 'rgba(255, 255, 255, 0.7)' : '#475569',
                    fontSize: '13px',
                    fontWeight: 600,
                    fontFamily: "'Montserrat', 'Kantumruy Pro', sans-serif",
                    letterSpacing: '0.01em',
                    textAlign: 'center',
                    maxWidth: '360px',
                  }}
                >
                  {message}
                </p>
              )}
            </div>

            {/* Skeleton rows */}
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {/* Header skeleton */}
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '4px' }}>
                <ShimmerBox width="40px" height="40px" radius="10px" accent={accent} delay={0} isDark={isDark} />
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <ShimmerBox width="45%" height="14px" radius="6px" accent={accent} delay={60} isDark={isDark} />
                  <ShimmerBox width="30%" height="10px" radius="6px" accent={accent} delay={120} isDark={isDark} />
                </div>
                <ShimmerBox width="80px" height="32px" radius="8px" accent={accent} delay={180} isDark={isDark} />
              </div>

              {/* KPI row skeleton */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '10px' }}>
                {[0, 1, 2, 3].map((i) => (
                  <ShimmerBox key={i} width="100%" height="72px" radius="12px" accent={accent} delay={i * 80} isDark={isDark} />
                ))}
              </div>

              {/* Table rows skeleton */}
              {Array.from({ length: rows }).map((_, i) => (
                <div key={i} style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                  <ShimmerBox width="16px" height="16px" radius="4px" accent={accent} delay={i * 50} isDark={isDark} />
                  <ShimmerBox width="36px" height="36px" radius="8px" accent={accent} delay={i * 50 + 30} isDark={isDark} />
                  <ShimmerBox width={`${50 + (i % 3) * 15}%`} height="12px" radius="6px" accent={accent} delay={i * 50 + 60} isDark={isDark} />
                  <div style={{ flex: 1 }} />
                  <ShimmerBox width="60px" height="12px" radius="6px" accent={accent} delay={i * 50 + 90} isDark={isDark} />
                  <ShimmerBox width="50px" height="24px" radius="8px" accent={accent} delay={i * 50 + 120} isDark={isDark} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actual content — rendered beneath to preserve state */}
        {children && (
          <div
            style={{
              visibility: visible && !suppressOverlay ? 'hidden' : 'visible',
              opacity: fading ? 0 : 1,
              transition: 'opacity 300ms ease',
            }}
          >
            {children}
          </div>
        )}

        <style>{`
          @keyframes pl-spin { to { transform: rotate(360deg); } }
          @keyframes pl-shimmer {
            0%   { background-position: -400px 0; }
            100% { background-position: 400px 0; }
          }
        `}</style>
      </div>
    </PageLoaderContext.Provider>
  )
}

const ShimmerBox = ({ width, height, radius, accent, delay = 0, isDark = true }) => (
  <div
    style={{
      width,
      height,
      borderRadius: radius,
      flexShrink: 0,
      background: isDark
        ? 'linear-gradient(90deg, rgba(255, 255, 255, 0.03) 25%, rgba(255, 255, 255, 0.08) 50%, rgba(255, 255, 255, 0.03) 75%)'
        : 'linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%)',
      backgroundSize: '400px 100%',
      animation: `pl-shimmer 1.4s ease-in-out ${delay}ms infinite`,
      border: isDark ? '1px solid rgba(255, 255, 255, 0.02)' : '1px solid #e2e8f0',
    }}
  />
)

export default PageLoader
