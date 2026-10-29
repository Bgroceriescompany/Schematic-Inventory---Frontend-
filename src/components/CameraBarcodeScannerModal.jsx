import React, { useEffect, useRef, useState, useCallback } from 'react'
import { useTheme } from '../context/ThemeContext'
import { isIOSDevice } from '../utils/scannerUtils'
import { useCameraScanner } from '../hooks/useCameraScanner'

/**
 * Audio beep synthesizer using Web Audio API so it works offline
 * without any external sound assets.
 */
function playBeepSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1400, ctx.currentTime)
    gain.gain.setValueAtTime(0.18, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.15)
    setTimeout(() => {
      try {
        ctx.close()
      } catch {
        // ignore
      }
    }, 200)
  } catch {
    // Ignore if audio context cannot play
  }
}

/**
 * CameraBarcodeScannerModal
 * Full camera QR & Barcode scanner modal tailored for phone and desktop.
 *
 * Props:
 * - isOpen: boolean
 * - onClose: () => void
 * - onScan: (decodedText: string) => void
 * - title?: string
 */
export function CameraBarcodeScannerModal({
  isOpen,
  onClose,
  onScan,
  onDetected,
  title = 'Scan Barcode or QR Code',
}) {
  const { theme } = useTheme()
  const [scannerId] = useState(() => `html5-qr-${Math.random().toString(36).slice(2, 9)}`)
  const [manualCode, setManualCode] = useState('')
  const [scannedFeedback, setScannedFeedback] = useState(null)
  const isIOS = isIOSDevice()
  const isMobileDevice = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '') || isIOS
  const handleSuccess = decodedText => {
    if (typeof onScan === 'function') onScan(decodedText)
    if (typeof onDetected === 'function') onDetected(decodedText)
    onClose?.()
  }
  const { fileInputRef, errorMsg, isLoading, isScanning, cameras, selectedCameraId, facingMode,
    hasTorch, torchOn, torchNotice, setTorchNotice, startScanner, stopScanner,
    handleCameraChange, handleSwitchCamera, handleToggleTorch, handleFileUpload } = useCameraScanner({
      scannerId, enabled: isOpen,
      onResult: value => {
        playBeepSound()
        setScannedFeedback(value)
        stopScanner().then(() => handleSuccess(value))
      },
    })
  useEffect(() => { if (isOpen) setScannedFeedback(null) }, [isOpen])

  // Keydown Escape
  useEffect(() => {
    if (!isOpen) return
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        stopScanner().then(onClose)
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [isOpen, onClose, stopScanner])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 backdrop-blur-md animate-fade-in"
      style={{
        background: theme === 'dark' ? 'rgba(15, 23, 42, 0.85)' : 'rgba(0, 0, 0, 0.6)',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopScanner().then(onClose)
        }
      }}
    >
      <div
        className="relative w-full max-w-md overflow-hidden rounded-3xl shadow-2xl flex flex-col max-h-[92vh]"
        style={{
          border: theme === 'dark' ? '1px solid rgba(148, 163, 184, 0.2)' : '1px solid rgba(203, 213, 225, 0.5)',
          background: theme === 'dark' ? '#0f172a' : '#ffffff',
          color: theme === 'dark' ? '#f1f5f9' : '#0f172a',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-4 shrink-0"
          style={{
            borderBottomColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.15)' : 'rgba(226, 232, 240, 0.8)',
            background: theme === 'dark' ? 'rgba(15, 23, 42, 0.6)' : 'rgba(248, 250, 252, 0.6)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1"
              style={{
                background: theme === 'dark' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(34, 197, 94, 0.1)',
                color: theme === 'dark' ? '#4ade80' : '#16a34a',
                ringColor: theme === 'dark' ? 'rgba(34, 197, 94, 0.3)' : 'rgba(34, 197, 94, 0.2)',
              }}
            >
              <CameraScanIcon />
            </span>
            <div className="min-w-0">
              <h3
                className="text-sm sm:text-base font-bold truncate tracking-tight"
                style={{ color: theme === 'dark' ? '#ffffff' : '#0f172a' }}
              >
                {title}
              </h3>
              <div className="flex items-center gap-2 mt-0.5">
                <span
                  className="text-[11px] truncate"
                  style={{ color: theme === 'dark' ? '#94a3b8' : '#64748b' }}
                >
                  Point camera at 1D Barcode or QR
                </span>
                <span
                  className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-bold border"
                  style={{
                    background: theme === 'dark' ? 'rgba(34, 197, 94, 0.2)' : 'rgba(34, 197, 94, 0.15)',
                    color: theme === 'dark' ? '#4ade80' : '#16a34a',
                    borderColor: theme === 'dark' ? 'rgba(34, 197, 94, 0.3)' : 'rgba(34, 197, 94, 0.25)',
                  }}
                >
                  {facingMode === 'environment' ? 'Rear Cam' : 'Front Cam'}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => stopScanner().then(onClose)}
            className="flex h-8 w-8 items-center justify-center rounded-xl transition hover:bg-opacity-80"
            style={{
              background: theme === 'dark' ? 'rgba(148, 163, 184, 0.15)' : 'rgba(226, 232, 240, 0.5)',
              color: theme === 'dark' ? '#cbd5e1' : '#475569',
            }}
            aria-label="Close scanner"
          >
            ✕
          </button>
        </div>

        {/* Viewfinder Area */}
        <div className="relative flex-1 bg-black flex flex-col items-center justify-center min-h-[300px] max-h-[460px] overflow-hidden">
          {/* HTML5 QR Code Mount Element */}
          <div
            id={scannerId}
            className="w-full flex items-center justify-center overflow-hidden [&_video]:w-full [&_video]:h-auto"
          />

          {/* Aiming Reticle Overlay (Laser & Guide Frame) */}
          {!errorMsg && !isLoading && isScanning && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative w-[90%] max-w-[360px] h-[210px] rounded-2xl border-2 border-green-400/70 shadow-[0_0_20px_rgba(34,197,94,0.35)] flex flex-col justify-between p-2">
                {/* Corner markers */}
                <span className="absolute -top-1 -left-1 h-5 w-5 border-t-4 border-l-4 border-green-400 rounded-tl-lg" />
                <span className="absolute -top-1 -right-1 h-5 w-5 border-t-4 border-r-4 border-green-400 rounded-tr-lg" />
                <span className="absolute -bottom-1 -left-1 h-5 w-5 border-b-4 border-l-4 border-green-400 rounded-bl-lg" />
                <span className="absolute -bottom-1 -right-1 h-5 w-5 border-b-4 border-r-4 border-green-400 rounded-br-lg" />

                {/* Animated Scan Line */}
                <div className="scanner-laser-line pointer-events-none absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-green-400 to-transparent shadow-[0_0_8px_#22c55e]" />

                <div className="w-full text-center mt-auto">
                  <span className="inline-block rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold text-green-300 backdrop-blur-xs">
                    Align Barcode or QR within frame (Hold 15–20 cm away for iPhone Pro)
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Tap to Start Camera Overlay (Crucial for iOS Safari direct user-gesture token) */}
          {!isScanning && !isLoading && !errorMsg && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-950/85 text-white p-6 text-center gap-3">
              <button
                type="button"
                onClick={() => startScanner()}
                className="px-5 py-3 rounded-2xl bg-green-600 hover:bg-green-500 text-white text-xs sm:text-sm font-black transition shadow-xl shadow-green-600/30 flex items-center gap-2 active:scale-95 cursor-pointer"
              >
                <span>📷</span>
                <span>Tap to Open Camera</span>
              </button>
              <p className="text-[11px] text-slate-400">
                Or tap "Photo" below to snap with iPhone Camera directly
              </p>
            </div>
          )}

          {/* Loading Overlay */}
          {isLoading && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-950 p-6 text-center">
              <div className="h-9 w-9 animate-spin rounded-full border-3 border-green-500 border-t-transparent" />
              <p className="text-xs font-semibold text-slate-300">
                Opening camera…
              </p>
              <p className="text-[11px] text-slate-500 max-w-xs">
                Please grant camera access when prompted by your browser.
              </p>
            </div>
          )}

          {/* Scanned Success Flash */}
          {scannedFeedback && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-green-500/90 text-slate-950 p-4 animate-scale-up text-center">
              <span className="text-4xl">✓</span>
              <p className="text-base font-black mt-2">Scanned Successfully!</p>
              <p className="text-xs font-mono font-bold bg-white/80 rounded-lg px-3 py-1 mt-1 break-all">
                {scannedFeedback}
              </p>
            </div>
          )}

          {/* Informative Torch / Flash Notice */}
          {torchNotice && (
            <div className="absolute top-3 left-3 right-3 z-30 flex items-center justify-center p-2.5 rounded-xl bg-amber-500/95 text-slate-950 font-bold text-xs shadow-lg animate-fade-in text-center">
              <span>💡 {torchNotice}</span>
            </div>
          )}

          {/* Error / No Camera Fallback */}
          {errorMsg && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center p-6 text-center bg-slate-950/95 space-y-3">
              <span className="text-3xl text-amber-400">⚠️</span>
              <p className="text-xs sm:text-sm font-bold text-white max-w-xs leading-relaxed">{errorMsg}</p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-2xl bg-green-600 px-4 py-2.5 text-xs font-black text-white transition hover:bg-green-500 active:scale-95 shadow-lg shadow-green-600/30 flex items-center gap-1.5 cursor-pointer"
                >
                  <span>📸</span>
                  <span>Scan a Photo</span>
                </button>
                <button
                  type="button"
                  onClick={() => startScanner()}
                  className="rounded-2xl bg-slate-800 border border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-200 transition hover:bg-slate-700 active:scale-95 cursor-pointer"
                >
                  Retry Camera
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Action Controls & Manual Input */}
        <div
          className="p-4 border-t space-y-3 shrink-0"
          style={{
            background: theme === 'dark' ? '#0a0f1a' : '#f8fafc',
            borderTopColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.15)' : 'rgba(226, 232, 240, 0.8)',
          }}
        >
          {/* Sanitized Camera Lens Selection Dropdown */}
          {cameras.length > 1 && (
            <div
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs"
              style={{
                borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.2)' : 'rgba(203, 213, 225, 0.6)',
                background: theme === 'dark' ? 'rgba(148, 163, 184, 0.08)' : '#ffffff',
                color: theme === 'dark' ? '#f1f5f9' : '#0f172a',
              }}
            >
              <span className="opacity-70 text-[11px] font-bold">Lens:</span>
              <select
                value={selectedCameraId || (facingMode === 'user' ? 'user' : 'environment')}
                onChange={handleCameraChange}
                className="bg-transparent text-xs font-semibold outline-none flex-1 truncate cursor-pointer"
                style={{ color: 'inherit' }}
              >
                {cameras.map((cam, idx) => (
                  <option key={cam.id} value={cam.id} className="bg-slate-900 text-white">
                    {cam.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            {/* Torch button (if device supports it, or informative notice on iOS Safari) */}
            {hasTorch ? (
              <button
                type="button"
                onClick={handleToggleTorch}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition active:scale-95"
                style={{
                  borderColor: torchOn
                    ? (theme === 'dark' ? 'rgba(251, 191, 36, 0.4)' : 'rgba(251, 191, 36, 0.5)')
                    : (theme === 'dark' ? 'rgba(148, 163, 184, 0.2)' : 'rgba(203, 213, 225, 0.5)'),
                  background: torchOn
                    ? (theme === 'dark' ? 'rgba(251, 191, 36, 0.2)' : 'rgba(251, 191, 36, 0.15)')
                    : (theme === 'dark' ? 'rgba(148, 163, 184, 0.1)' : '#ffffff'),
                  color: torchOn
                    ? (theme === 'dark' ? '#fbbf24' : '#d97706')
                    : (theme === 'dark' ? '#cbd5e1' : '#475569'),
                }}
                title="Toggle flashlight"
              >
                <span>{torchOn ? '🔦 Flash On' : '💡 Flashlight'}</span>
              </button>
            ) : isMobileDevice || isIOS ? (
              <button
                type="button"
                onClick={() => {
                  setTorchNotice('Flashlight control is unavailable on this camera or browser.')
                  setTimeout(() => setTorchNotice(null), 3500)
                }}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium opacity-60 cursor-pointer"
                style={{
                  borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.15)' : 'rgba(203, 213, 225, 0.4)',
                  background: theme === 'dark' ? 'rgba(148, 163, 184, 0.05)' : '#ffffff',
                  color: theme === 'dark' ? '#94a3b8' : '#94a3b8',
                }}
                title="Flashlight unavailable on this camera"
              >
                <span>💡 Flashlight (N/A)</span>
              </button>
            ) : null}

            {/* Switch Camera Button */}
            <button
              type="button"
              onClick={handleSwitchCamera}
              className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border py-2.5 px-2 text-xs font-bold transition active:scale-95 shadow-sm"
              style={{
                borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.3)' : 'rgba(203, 213, 225, 0.5)',
                background: theme === 'dark' ? 'rgba(148, 163, 184, 0.15)' : '#ffffff',
                color: theme === 'dark' ? '#f1f5f9' : '#0f172a',
              }}
              title="Flip between front and rear cameras"
            >
              <SwitchCameraIcon />
              <span>{facingMode === 'environment' ? '📷 Flip to Front' : '📷 Flip to Back'}</span>
            </button>

            {/* Photo / File upload fallback */}
            <label
              className="flex items-center justify-center gap-1 rounded-xl border py-2.5 px-3 text-xs font-bold cursor-pointer transition active:scale-95 shrink-0"
              style={{
                borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.2)' : 'rgba(203, 213, 225, 0.5)',
                background: theme === 'dark' ? 'rgba(148, 163, 184, 0.1)' : '#ffffff',
                color: theme === 'dark' ? '#cbd5e1' : '#475569',
              }}
              title="Scan barcode from photo or camera roll"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileUpload}
                className="hidden"
              />
              <span>📁 Photo</span>
            </label>

            <button
              type="button"
              onClick={() => stopScanner().then(onClose)}
              className="rounded-xl border px-3.5 py-2.5 text-xs font-bold transition shrink-0"
              style={{
                borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.2)' : 'rgba(203, 213, 225, 0.5)',
                background: theme === 'dark' ? 'rgba(148, 163, 184, 0.1)' : '#ffffff',
                color: theme === 'dark' ? '#94a3b8' : '#64748b',
              }}
            >
              Cancel
            </button>
          </div>

          {/* Manual Input Fallback */}
          <div
            className="pt-2 border-t"
            style={{
              borderTopColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.1)' : 'rgba(226, 232, 240, 0.8)',
            }}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault()
                const trimmed = manualCode.trim()
                if (trimmed) {
                  playBeepSound()
                  stopScanner().then(() => {
                    handleSuccess(trimmed)
                  })
                }
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Or type/paste barcode manually…"
                className="flex-1 rounded-xl border py-2 px-3 text-xs font-semibold outline-none focus:ring-1"
                style={{
                  borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.2)' : 'rgba(203, 213, 225, 0.5)',
                  background: theme === 'dark' ? 'rgba(148, 163, 184, 0.05)' : '#ffffff',
                  color: theme === 'dark' ? '#f1f5f9' : '#0f172a',
                }}
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="rounded-xl px-3.5 py-2 text-xs font-black text-white shadow-md transition hover:brightness-110 disabled:opacity-40"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                Use Code
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Embedded CSS Animation for Scanner Laser Line */}
      <style>{`
        @keyframes laserMove {
          0% { top: 10%; opacity: 0.3; }
          50% { top: 88%; opacity: 1; }
          100% { top: 10%; opacity: 0.3; }
        }
        .scanner-laser-line {
          animation: laserMove 2.2s ease-in-out infinite;
        }
      `}</style>
    </div>
  )
}

function CameraScanIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 7V5a2 2 0 0 1 2-2h2" />
      <path d="M17 3h2a2 2 0 0 1 2 2v2" />
      <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
      <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
      <rect x="7" y="7" width="10" height="10" rx="1" />
      <line x1="7" y1="12" x2="17" y2="12" strokeDasharray="2 2" />
    </svg>
  )
}

function SwitchCameraIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 10c0-4.418-3.582-8-8-8s-8 3.582-8 8" />
      <path d="M4 14c0 4.418 3.582 8 8 8s8-3.582 8-8" />
      <polyline points="20 6 20 10 16 10" />
      <polyline points="4 18 4 14 8 14" />
    </svg>
  )
}

export default CameraBarcodeScannerModal
