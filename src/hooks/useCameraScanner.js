import { useCallback, useEffect, useRef, useState } from 'react'
import { Html5Qrcode, Html5QrcodeSupportedFormats as F } from 'html5-qrcode'
import { createScannerSession } from '../utils/scannerSession'
import { isSecureCameraContext, hasMediaDevicesSupport, listActiveCameraDevices, scanFileOptimized } from '../utils/scannerUtils'

export const SCANNER_FORMATS = [F.QR_CODE, F.EAN_13, F.EAN_8, F.CODE_128, F.CODE_39, F.CODE_93, F.UPC_A, F.UPC_E, F.CODABAR, F.ITF, F.DATA_MATRIX, F.PDF_417, F.AZTEC]

export function useCameraScanner({ scannerId, enabled = true, onResult }) {
  const callbacks = useRef({ onResult }); callbacks.current = { onResult }
  const mounted = useRef(false)
  const fileInputRef = useRef(null)
  const sessionRef = useRef(null)
  if (!sessionRef.current) sessionRef.current = createScannerSession(() => new Html5Qrcode(scannerId, {
    formatsToSupport: SCANNER_FORMATS, verbose: false,
    experimentalFeatures: { useBarCodeDetectorIfSupported: false },
  }))
  const session = sessionRef.current
  const scannerRef = useRef(null)
  const activeTrack = useRef(null)
  const [errorMsg, setErrorMsg] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isScanning, setIsScanning] = useState(false)
  const [cameras, setCameras] = useState([])
  const [selectedCameraId, setSelectedCameraId] = useState('environment')
  const [facingMode, setFacingMode] = useState('environment')
  const facing = useRef('environment')
  const [hasTorch, setHasTorch] = useState(false)
  const [torchOn, setTorchOn] = useState(false)
  const [torchNotice, setTorchNotice] = useState(null)
  const stopScanner = useCallback(async () => {
    const stopping = session.stop()
    scannerRef.current = null; activeTrack.current = null
    if (mounted.current) { setIsScanning(false); setHasTorch(false); setTorchOn(false) }
    stopping.catch(() => {})
  }, [session])
  const startScanner = useCallback(async (deviceId = null, requestedFacing = null) => {
    if (!mounted.current) return
    setErrorMsg(null); setTorchNotice(null); setIsLoading(true)
    if (!isSecureCameraContext() || !hasMediaDevicesSupport()) {
      setIsLoading(false)
      setErrorMsg('Live scanning needs HTTPS and camera access. Open the shared HTTPS link in Safari or Chrome, or use Photo to scan an image.')
      return
    }
    const targetFacing = requestedFacing || facing.current
    facing.current = targetFacing
    try {
      await session.start({ deviceId, facingMode: targetFacing,
        onResult: value => { if (mounted.current) { scannerRef.current = session.instance; callbacks.current.onResult(value) } },
        onReady: async instance => {
          if (!mounted.current) return
          scannerRef.current = instance
          const video = document.getElementById(scannerId)?.querySelector('video')
          const track = video?.srcObject?.getVideoTracks?.()[0]
          activeTrack.current = track
          const settings = track?.getSettings?.() || {}
          const actualFacing = settings.facingMode || targetFacing
          facing.current = actualFacing; setFacingMode(actualFacing)
          setSelectedCameraId(settings.deviceId || deviceId || actualFacing)
          setIsScanning(true); setIsLoading(false)
          let caps = {}
          try { caps = track?.getCapabilities?.() || {} } catch {}
          setHasTorch(Boolean(caps.torch)); setTorchOn(false)
          if (caps.focusMode?.includes('continuous')) {
            track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {})
          }
          // Enumeration must not request a second stream; preserve every physical lens.
          const devices = await listActiveCameraDevices().catch(() => [])
          if (mounted.current && session.instance === instance) setCameras(devices.map((d, i) => ({ ...d, label: d.label || `Camera ${i + 1}` })))
        },
      })
    } catch (error) {
      if (!mounted.current) return
      setIsLoading(false); setIsScanning(false)
      const name = String(error?.name || error)
      setErrorMsg(/NotAllowed|PermissionDenied|SecurityError/.test(name)
        ? 'Camera access was denied. Allow Camera in this browser’s site settings, then tap Retry Camera.'
        : /NotReadable|TrackStart/.test(name)
          ? 'The camera is busy. Close other camera apps or browser tabs, then tap Retry Camera.'
          : /NotFound|DevicesNotFound/.test(name)
            ? 'No camera was found. Connect a webcam or use Photo to scan an image.'
            : 'Camera could not start. Select another camera, retry, or use Photo to scan an image.')
    }
  }, [scannerId, session])
  useEffect(() => {
    mounted.current = enabled
    setIsLoading(false); setIsScanning(false); setErrorMsg(null)
    // Start from the visible camera button on every device (Safari user gesture).
    return () => { mounted.current = false; session.stop().catch(() => {}) }
  }, [enabled, session, startScanner])
  const handleCameraChange = e => startScanner(e.target.value)
  const handleSwitchCamera = () => startScanner(null, facing.current === 'environment' ? 'user' : 'environment')
  const handleToggleTorch = async () => {
    try {
      const track = activeTrack.current
      if (!track?.getCapabilities?.().torch) throw Error('Unsupported')
      await track.applyConstraints({ advanced: [{ torch: !torchOn }] })
      setTorchOn(!torchOn)
    } catch { setTorchNotice('Flashlight control is unavailable on this camera or browser.') }
  }
  const handleFileUpload = async e => {
    const file = e.target.files?.[0]
    if (!file) return
    setErrorMsg(null); setIsLoading(true); setIsScanning(false)
    scannerRef.current = null
    try {
      const value = await session.scanFile(file, scanFileOptimized)
      if (mounted.current && value) callbacks.current.onResult(value)
    } catch {
      if (mounted.current) setErrorMsg('No QR code or barcode detected. Keep the whole code sharp and well lit, then try another photo.')
    } finally {
      if (mounted.current) setIsLoading(false)
      e.target.value = ''
    }
  }
  const resumeScanner = () => { try { if (!session.resume()) startScanner() } catch { startScanner() } }
  return { scannerRef, fileInputRef, errorMsg, isLoading, isScanning, cameras, selectedCameraId, facingMode,
    hasTorch, torchOn, torchNotice, setTorchNotice, startScanner, stopScanner, handleCameraChange,
    handleSwitchCamera, handleToggleTorch, handleFileUpload, resumeScanner }
}
