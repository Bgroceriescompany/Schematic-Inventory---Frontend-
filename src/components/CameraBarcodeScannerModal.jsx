import React, { useEffect, useRef, useState, useCallback } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode'
import { useTheme } from '../context/ThemeContext'
import {
  isIOSDevice,
  isSecureCameraContext,
  hasMediaDevicesSupport,
  calculateQrBox,
  scanFileOptimized,
<<<<<<< HEAD
  listActiveCameraDevices,
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
} from '../utils/scannerUtils'

/**
 * Retail and location barcode formats supported across all devices
 */
const SUPPORTED_RETAIL_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
]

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
  const scannerRef = useRef(null)
  const isStoppingRef = useRef(false)
  const isStartingRef = useRef(false)
  const observerRef = useRef(null)
  const activeTrackRef = useRef(null)
  const activeStreamRef = useRef(null)
  const fileInputRef = useRef(null)
  const [errorMsg, setErrorMsg] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [hasTorch, setHasTorch] = useState(false)
  const [torchOn, setTorchOn] = useState(false)
  const [torchNotice, setTorchNotice] = useState(null)
  const [cameras, setCameras] = useState([])
  const [selectedCameraId, setSelectedCameraId] = useState(null)
  const [facingMode, setFacingMode] = useState('environment') // Default to rear camera on phones
  const facingModeRef = useRef('environment')
  const [manualCode, setManualCode] = useState('')
  const [scannedFeedback, setScannedFeedback] = useState(null)
  const [isScanning, setIsScanning] = useState(false)

  // Device & Platform Detection
  const isIOS = isIOSDevice()

  const isMobileDevice = typeof navigator !== 'undefined' && (
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '') ||
    (('ontouchstart' in window) || navigator.maxTouchPoints > 0)
  )

  // Unified callback trigger supporting both onScan and onDetected
  const handleSuccess = useCallback(
    (decodedText) => {
      if (typeof onScan === 'function') onScan(decodedText)
      if (typeof onDetected === 'function') onDetected(decodedText)
      if (typeof onClose === 'function') onClose()
    },
    [onScan, onDetected, onClose]
  )

  // Sanitize camera list: deduplicate & simplify on mobile/iOS to two clean choices (Back Camera & Front Camera)
  const sanitizeCameraList = useCallback((rawDevices) => {
    if (isIOS || isMobileDevice) {
      return [
        { id: 'environment', label: 'Back Camera', facingMode: 'environment' },
        { id: 'user', label: 'Front Camera', facingMode: 'user' },
      ]
    }

    if (!Array.isArray(rawDevices) || rawDevices.length === 0) return []

    const clean = []
    const seen = new Set()
    for (const cam of rawDevices) {
      const label = cam.label || ''
      // Exclude redundant virtual compound multi-lens setups (e.g. Back Triple Camera)
      if (/triple|dual wide|ultra wide|telephoto/i.test(label)) continue
      const simplified = label.replace(/\([0-9a-f]{4}:[0-9a-f]{4}\)/i, '').trim()
      if (!seen.has(simplified)) {
        seen.add(simplified)
        clean.push({
          id: cam.id || cam.deviceId,
          label: simplified || `Camera ${clean.length + 1}`,
          facingMode: /front|user|selfie/i.test(label) ? 'user' : 'environment',
        })
      }
    }

    return clean.length > 0
      ? clean
      : rawDevices.map((d, i) => ({
          id: d.id || d.deviceId,
          label: d.label || `Camera ${i + 1}`,
          facingMode: 'environment',
        }))
  }, [isIOS, isMobileDevice])

  // Ensure <video> element has proper attributes on iOS Safari and mobile WebViews
  const applyMobileVideoAttributes = useCallback((elementId) => {
    try {
      const container = document.getElementById(elementId)
      if (!container) return
      const video = container.querySelector('video')
      if (video) {
        // Crucial for iOS Safari inline playback without taking over fullscreen
        video.setAttribute('playsinline', 'true')
        video.setAttribute('webkit-playsinline', 'true')
        video.setAttribute('muted', 'true')
        video.setAttribute('autoplay', 'true')
        video.playsInline = true
        video.muted = true
        video.autoplay = true

        const playVideo = () => {
          video.play().catch((err) => {
            console.warn('Video play onloadedmetadata catch:', err)
          })
        }

        if (video.readyState >= 1) {
          playVideo()
        } else {
          video.addEventListener('loadedmetadata', playVideo, { once: true })
        }

        if (video.paused) {
          video.play().catch(() => {})
        }
      }
    } catch (err) {
      console.warn('applyMobileVideoAttributes warning:', err)
    }
  }, [])

  // Clean stream lifecycle: cleanly stops all media tracks and resets torch before any new stream request
  const stopScanner = useCallback(async () => {
    if (isStoppingRef.current) return
    isStoppingRef.current = true

    if (observerRef.current) {
      try {
        observerRef.current.disconnect()
      } catch {
        // ignore
      }
      observerRef.current = null
    }

    // 1. Turn off torch if active
    if (torchOn) {
      try {
        if (activeTrackRef.current && typeof activeTrackRef.current.applyConstraints === 'function') {
          await activeTrackRef.current.applyConstraints({ advanced: [{ torch: false }] })
        }
      } catch {
        // ignore
      }
      setTorchOn(false)
    }

    // 2. Explicitly stop and release all MediaStream tracks before requesting a new stream
    try {
      if (activeTrackRef.current) {
        try {
          activeTrackRef.current.stop()
        } catch {}
        activeTrackRef.current = null
      }
      if (activeStreamRef.current && typeof activeStreamRef.current.getTracks === 'function') {
        activeStreamRef.current.getTracks().forEach((track) => {
          try {
            track.stop()
          } catch {}
        })
        activeStreamRef.current = null
      }
      const container = document.getElementById(scannerId)
      const videos = container ? container.querySelectorAll('video') : document.querySelectorAll(`#${scannerId} video`)
      videos.forEach((vid) => {
        if (vid.srcObject && typeof vid.srcObject.getTracks === 'function') {
          vid.srcObject.getTracks().forEach((track) => {
            try {
              track.stop()
            } catch {}
          })
          vid.srcObject = null
        }
        try {
          vid.pause()
        } catch {}
        vid.removeAttribute('src')
        try {
          vid.load()
        } catch {}
      })
    } catch (err) {
      console.warn('Track cleanup error:', err)
    }

    // 3. Stop Html5Qrcode instance
    const instance = scannerRef.current
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop()
        }
        await instance.clear()
      } catch (err) {
        console.warn('Scanner stop error:', err)
      } finally {
        scannerRef.current = null
      }
    }

    setHasTorch(false)
    setTorchOn(false)
    setIsScanning(false)
    isStoppingRef.current = false
  }, [scannerId, torchOn])

  // Start scanner with rear camera priority, mobile constraints, and graceful fallbacks
  const startScanner = useCallback(
    async (targetDeviceId = null, targetFacing = null) => {
      if (isStartingRef.current) return
      isStartingRef.current = true

      try {
        // Clean up existing stream tracks first
        await stopScanner()
        setIsLoading(true)
        setErrorMsg(null)

        // Check secure context and mediaDevices availability
        const isSecure = isSecureCameraContext()
        const hasMediaDevices = hasMediaDevicesSupport()

<<<<<<< HEAD
        if (!isSecure || !hasMediaDevices) {
          setIsLoading(false)
          setErrorMsg(
            'Live camera scanning needs a trusted HTTPS connection and camera permission. On iPhone, open this page in Safari and allow Camera access. You can also try Scan Photo below.'
=======
        if (!isSecure && !hasMediaDevices) {
          setIsLoading(false)
          setErrorMsg(
            'Apple iOS requires HTTPS for live camera streaming over Wi-Fi (http://...). Tap "📸 Open iPhone Camera & Scan" below to snap and scan directly (works 100% on HTTP!), or launch with "npm run dev:https" on your PC.'
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
          )
          return
        }

        // Handle facing mode resolution
        let requestedFacing = targetFacing
        let requestedDeviceId = targetDeviceId

        if (targetDeviceId === 'environment' || targetDeviceId === 'user') {
          requestedFacing = targetDeviceId
          requestedDeviceId = null
        }

        // Prioritize rear camera (environment) on mobile
        const activeFacing = requestedFacing || facingModeRef.current || 'environment'
        facingModeRef.current = activeFacing
        setFacingMode(activeFacing)
        setSelectedCameraId(activeFacing)

        // Set up synchronous MutationObserver on container so video elements get iOS playsinline immediately
        const container = document.getElementById(scannerId)
        if (container) {
          const applyAttrs = (vid) => {
            if (!vid) return
            vid.setAttribute('playsinline', 'true')
            vid.setAttribute('webkit-playsinline', 'true')
            vid.setAttribute('muted', 'true')
            vid.setAttribute('autoplay', 'true')
            vid.playsInline = true
            vid.muted = true
            vid.autoplay = true
            if (vid.paused) {
              vid.play().catch(() => {})
            }
          }
          const existingVid = container.querySelector('video')
          if (existingVid) applyAttrs(existingVid)

          if (observerRef.current) {
            observerRef.current.disconnect()
          }
          observerRef.current = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
              for (const node of mutation.addedNodes) {
                if (node.nodeName === 'VIDEO') {
                  applyAttrs(node)
                } else if (node.querySelectorAll) {
                  node.querySelectorAll('video').forEach(applyAttrs)
                }
              }
            }
          })
          observerRef.current.observe(container, { childList: true, subtree: true })
        }

        const instance = new Html5Qrcode(scannerId, {
          formatsToSupport: SUPPORTED_RETAIL_FORMATS,
          verbose: false,
          useBarCodeDetectorIfSupported: false, // Disabled for iOS WebKit compatibility; uses rock-solid cross-platform ZXing engine
          experimentalFeatures: {
            useBarCodeDetectorIfSupported: false,
          },
        })
        scannerRef.current = instance

        // Wide rectangular scanning bounding box (optimized for fast 1D retail barcodes + 2D QR decoding on iOS)
        const scanConfig = {
          fps: 15,
          disableFlip: false,
          qrbox: calculateQrBox,
        }

        const onScanSuccess = (decodedText) => {
          playBeepSound()
          if (navigator.vibrate) {
            try {
              navigator.vibrate([50, 40, 50])
            } catch {
              // ignore
            }
          }
          setScannedFeedback(decodedText)
          setTimeout(() => {
            stopScanner().then(() => {
              handleSuccess(decodedText)
            })
          }, 350)
        }

        let started = false

        // On desktop PC with an explicitly selected deviceId (not mobile/iOS), attempt deviceId first
        if (requestedDeviceId && !isIOS && !isMobileDevice) {
          try {
            await instance.start(
              requestedDeviceId,
              scanConfig,
              onScanSuccess,
              () => {}
            )
            started = true
          } catch (devErr) {
<<<<<<< HEAD
            if (/NotAllowed|PermissionDenied|SecurityError/i.test(String(devErr?.name || devErr))) throw devErr;
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
            console.warn('Direct deviceId start failed, auto-falling back to facingMode:', devErr)
          }
        }

        // Targeted camera startup cascade (DO NOT flip from rear environment to front user)
        if (!started) {
          // Attempt 1: Standard facingMode object { facingMode: activeFacing } (Supported natively by iOS Safari)
          try {
            await instance.start(
              { facingMode: activeFacing },
              scanConfig,
              onScanSuccess,
              () => {}
            )
            started = true
          } catch (err1) {
<<<<<<< HEAD
            if (/NotAllowed|PermissionDenied|SecurityError/i.test(String(err1?.name || err1))) throw err1;
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
            console.warn('Attempt 1 standard facingMode failed:', err1)
          }

          // Attempt 2: Exact facingMode constraint (Non-iOS only; iOS multi-camera arrays reject 'exact')
          if (!started && !isIOS) {
            try {
              await instance.start(
                { facingMode: { exact: activeFacing } },
                scanConfig,
                onScanSuccess,
                () => {}
              );
              started = true
            } catch (err2) {
<<<<<<< HEAD
            if (/NotAllowed|PermissionDenied|SecurityError/i.test(String(err2?.name || err2))) throw err2;
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
              console.warn('Attempt 2 exact facingMode failed:', err2)
            }
          }

          // Attempt 3: Enumerate devices to pick appropriate physical camera
          if (!started && navigator?.mediaDevices?.enumerateDevices) {
            try {
              const devices = await navigator.mediaDevices.enumerateDevices().catch(() => [])
              const videoDevices = devices.filter((d) => d.kind === 'videoinput')
              let matchedCam = null
              if (activeFacing === 'environment') {
                matchedCam =
                  videoDevices.find((d) => /back|rear|environment/i.test(d.label)) ||
                  videoDevices.find((d) => !/front|user|selfie/i.test(d.label))
              } else {
                matchedCam = videoDevices.find((d) => /front|user|selfie/i.test(d.label))
              }

              if (matchedCam && matchedCam.deviceId) {
                await instance.start(
                  matchedCam.deviceId,
                  scanConfig,
                  onScanSuccess,
                  () => {}
                )
                started = true
              }
            } catch (err3) {
<<<<<<< HEAD
            if (/NotAllowed|PermissionDenied|SecurityError/i.test(String(err3?.name || err3))) throw err3;
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
              console.warn('Attempt 3 enumerated deviceId failed:', err3)
            }
          }

          // Attempt 4: Fallback to opposite facingMode if requested camera fails
          if (!started) {
            try {
              const fallbackFacing = activeFacing === 'environment' ? 'user' : 'environment';
              await instance.start(
                { facingMode: fallbackFacing },
                scanConfig,
                onScanSuccess,
                () => {}
              );
              started = true;
              setFacingMode(fallbackFacing);
            } catch (err4) {
<<<<<<< HEAD
            if (/NotAllowed|PermissionDenied|SecurityError/i.test(String(err4?.name || err4))) throw err4;
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
              console.warn('Attempt 4 fallback facingMode failed:', err4);
            }
          }
        }

        if (!started) {
          throw new Error(
            activeFacing === 'environment'
              ? 'Could not start rear camera. Please check camera permission in iOS Settings > Safari, or tap "Snap Photo to Scan".'
              : 'Could not start front camera.'
          )
        }

        setIsScanning(true)
        setIsLoading(false)
        applyMobileVideoAttributes(scannerId)

        // Continuous autofocus for modern phones (especially iPhone Pro macro/autofocus)
        const videoEl = document.querySelector(`#${scannerId} video`)
        const stream = videoEl?.srcObject
        const track = stream?.getVideoTracks?.()[0]
        activeTrackRef.current = track || null
        activeStreamRef.current = stream || null

        if (track && typeof track.applyConstraints === 'function') {
          try {
            const caps = typeof track.getCapabilities === 'function' ? track.getCapabilities() : {}
            if (caps?.focusMode && Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
              await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] })
            }
          } catch (focusErr) {
            console.debug('Autofocus continuous constraint not applied:', focusErr)
          }
        }

        // Torch inspection
        let torchSupported = false
        if (track && typeof track.getCapabilities === 'function') {
          try {
            const caps = track.getCapabilities() || {}
            torchSupported = Boolean(caps.torch)
          } catch (e) {
            console.warn('Track getCapabilities error:', e)
          }
        }
        if (!torchSupported && typeof instance.getRunningTrackCameraCapabilities === 'function') {
          try {
            const caps = instance.getRunningTrackCameraCapabilities()
            torchSupported = Boolean(caps?.torchFeature?.()?.isSupported?.())
          } catch {
            // ignore
          }
        }
        setHasTorch(torchSupported)
        setTorchOn(false)

        // Refresh and sanitize camera list safely AFTER permission is granted
        try {
<<<<<<< HEAD
          const refreshedList = await listActiveCameraDevices()
=======
          const refreshedList = await Html5Qrcode.getCameras()
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
          const sanitized = sanitizeCameraList(refreshedList)
          setCameras(sanitized)
        } catch {
          const sanitized = sanitizeCameraList([])
          setCameras(sanitized)
        }
      } catch (err) {
        console.error('Failed to start barcode scanner:', err)
        setIsLoading(false)
        setIsScanning(false)
        const name = err?.name || ''
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMsg(
            'Camera permission was denied. Please allow camera access in your phone/browser settings, or tap "Snap Photo to Scan" below.'
          )
        } else if (name === 'OverconstrainedError') {
          setErrorMsg(
            'The requested camera settings are not supported on this device. Please tap "Switch Camera" or try snapping a photo.'
          )
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorMsg('No camera was detected on this device. You can snap a photo or enter the code manually.')
        } else {
          setErrorMsg(err?.message || 'Unable to start camera stream. Tap "Snap Photo to Scan" below or enter the code manually.')
        }
      } finally {
        isStartingRef.current = false
      }
    },
    [scannerId, stopScanner, handleSuccess, applyMobileVideoAttributes, sanitizeCameraList, isIOS, isMobileDevice]
  )

  // Toggle torch / flashlight via track constraints with graceful iOS Safari handling
  const handleToggleTorch = async () => {
    const track = activeTrackRef.current || document.querySelector(`#${scannerId} video`)?.srcObject?.getVideoTracks?.()[0]
    if (!track) return

    // iOS Safari does not support ImageCapture/WebRTC torch API natively
    const caps = typeof track.getCapabilities === 'function' ? track.getCapabilities() : null
    if (!caps?.torch) {
      setHasTorch(false)
      setTorchOn(false)
      setTorchNotice('Flashlight / Torch is not supported on iOS Safari (Apple WebKit limitation).')
      setTimeout(() => setTorchNotice(null), 3500)
      return
    }

    const nextTorch = !torchOn
    let applied = false

    try {
      await track.applyConstraints({
        advanced: [{ torch: nextTorch }],
      })
      applied = true
    } catch (err) {
      console.warn('Track torch constraint failed:', err)
      if (err.name === 'NotSupportedError' || err.name === 'OverconstrainedError') {
        setHasTorch(false)
        setTorchOn(false)
        setTorchNotice('Flashlight control is not supported on this browser (iOS Safari).')
        setTimeout(() => setTorchNotice(null), 3500)
        return
      }
    }

    if (!applied && scannerRef.current && typeof scannerRef.current.applyVideoConstraints === 'function') {
      try {
        await scannerRef.current.applyVideoConstraints({
          advanced: [{ torch: nextTorch }],
        })
        applied = true
      } catch (err) {
        console.warn('instance.applyVideoConstraints torch failed:', err)
        if (err.name === 'NotSupportedError' || err.name === 'OverconstrainedError') {
          setHasTorch(false)
          setTorchOn(false)
          setTorchNotice('Flashlight control is not supported on this browser (iOS Safari).')
          setTimeout(() => setTorchNotice(null), 3500)
          return
        }
      }
    }

    if (applied) {
      setTorchOn(nextTorch)
    }
  }

  // Switch camera between rear (environment) and front (user)
  const handleSwitchCamera = async () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment'
    setFacingMode(nextFacing)
    facingModeRef.current = nextFacing
    setSelectedCameraId(nextFacing)
    await startScanner(null, nextFacing)
  }

  // Handle camera dropdown change
  const handleCameraChange = async (e) => {
    const val = e.target.value
    setSelectedCameraId(val)
    if (val === 'environment' || val === 'user') {
      setFacingMode(val)
      facingModeRef.current = val
      await startScanner(null, val)
    } else if (val) {
      await startScanner(val)
    }
  }

  // File / Image scan fallback
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setIsLoading(true)
      setErrorMsg(null)
      await stopScanner()

      const fileScanner = new Html5Qrcode(scannerId, {
        formatsToSupport: SUPPORTED_RETAIL_FORMATS,
        verbose: false,
      })
      const decodedResult = await scanFileOptimized(fileScanner, file)
      try {
        await fileScanner.clear()
      } catch {
        // ignore
      }
      setIsLoading(false)
      playBeepSound()
      setScannedFeedback(decodedResult)
      setTimeout(() => {
        stopScanner().then(() => {
          handleSuccess(decodedResult)
        })
      }, 350)
    } catch (err) {
      setIsLoading(false)
      console.warn('Photo scan error:', err)
      setErrorMsg('Could not detect barcode or QR in this image. Please take a closer, well-lit photo or enter manually below.')
    } finally {
      if (e.target) {
        e.target.value = ''
      }
    }
  }

  // Lifecycle
  useEffect(() => {
    let mounted = true
    if (isOpen) {
<<<<<<< HEAD
      if (isIOS) {
        setIsLoading(false);
        return () => { mounted = false; stopScanner(); };
      }
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
      const t = setTimeout(() => {
        if (mounted) startScanner()
      }, 60)
      return () => {
        mounted = false
        clearTimeout(t)
        stopScanner()
      }
    } else {
      stopScanner()
    }
    return () => {
      mounted = false
      stopScanner()
    }
<<<<<<< HEAD
  }, [isOpen, startScanner, stopScanner, isIOS])
=======
  }, [isOpen, startScanner, stopScanner])
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278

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
            className="w-full flex items-center justify-center overflow-hidden [&_video]:w-full [&_video]:h-auto [&_video]:max-h-[460px] [&_video]:object-contain"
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
                Opening phone camera…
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
                  <span>Open iPhone Camera & Scan</span>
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
                  setTorchNotice('Flashlight / Torch is not supported on iOS Safari (Apple WebKit limitation).')
                  setTimeout(() => setTorchNotice(null), 3500)
                }}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium opacity-60 cursor-pointer"
                style={{
                  borderColor: theme === 'dark' ? 'rgba(148, 163, 184, 0.15)' : 'rgba(203, 213, 225, 0.4)',
                  background: theme === 'dark' ? 'rgba(148, 163, 184, 0.05)' : '#ffffff',
                  color: theme === 'dark' ? '#94a3b8' : '#94a3b8',
                }}
                title="Flashlight not supported on iOS Safari"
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
                style={{ backgroundColor: '#77BC1F' }}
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
