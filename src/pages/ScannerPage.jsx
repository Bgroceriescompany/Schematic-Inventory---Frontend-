import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { ArrowLeft, Camera, FlipHorizontal, Flashlight, Upload, Check, Copy, ExternalLink, RefreshCw, Smartphone, Laptop, Tablet, AlertTriangle, Volume2, X, MapPin, Package } from 'lucide-react';
import { useStore } from '../mapping/store';
import { useLang } from '../mapping/i18n';
import { parseLocationCode, getCategoryInfo, findLinkedStockRoomInfo } from '../utils/planogramData';
import LocationDetailModal from '../components/LocationDetailModal';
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
} from '../utils/scannerUtils';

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
];

/**
 * Offline Audio Beep Synthesizer using Web Audio API
 */
function playBeepSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1550, ctx.currentTime);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    setTimeout(() => {
      try {
        ctx.close();
      } catch {
        // ignore
      }
    }, 200);
  } catch {
    // Ignore audio errors if browser blocks autoplay
  }
}

export default function ScannerPage({ onBack, onApplyScan }) {
  const { db, act, viewLocationProducts, applyScanToLocations, scannerOrigin } = useStore();
  const { lang } = useLang();
  const isKh = lang === 'km' || lang === 'kh';
  const [selectedBlockForModal, setSelectedBlockForModal] = useState(null);

  const [scannerId] = useState(() => `universal-qr-reader-${Math.random().toString(36).slice(2, 8)}`);
  const scannerRef = useRef(null);
  const isStoppingRef = useRef(false);
  const isStartingRef = useRef(false);
  const observerRef = useRef(null);
  const activeTrackRef = useRef(null);
  const activeStreamRef = useRef(null);
  const fileInputRef = useRef(null);

  // Scanner state
  const [cameras, setCameras] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [facingMode, setFacingMode] = useState('environment'); // Default to back camera on phones
  const facingModeRef = useRef('environment');
  const [isScanning, setIsScanning] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState(null);
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [torchNotice, setTorchNotice] = useState(null);
  const [isPaused, setIsPaused] = useState(false);

  // Result state
  const [lastScannedText, setLastScannedText] = useState('');
  const [scanHistory, setScanHistory] = useState([]);
  const [copied, setCopied] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [showScanCompleteModal, setShowScanCompleteModal] = useState(false);

  // Device & Platform Detection
  const isIOS = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return (
      /iPad|iPhone|iPod/.test(navigator.userAgent || '') ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
  }, []);

  const isMobileDevice = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    return (
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '') ||
      (('ontouchstart' in window) || navigator.maxTouchPoints > 0)
    );
  }, []);

  const deviceType = useMemo(() => {
    const ua = navigator.userAgent || '';
    const isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) return 'tablet';
    if (/mobile|iphone|ipod|android/i.test(ua)) return 'phone';
    if (isTouch && window.innerWidth <= 1024) return 'tablet';
    return 'laptop-pc';
  }, []);

  // Sanitize camera list: deduplicate & simplify on mobile/iOS to two clean choices (Back Camera & Front Camera)
  const sanitizeCameraList = useCallback((rawDevices) => {
    if (isIOS || isMobileDevice) {
      return [
        {
          id: 'environment',
          label: isKh ? 'កាមេរ៉ាក្រោយ (Back Camera)' : 'Back Camera',
          facingMode: 'environment',
        },
        {
          id: 'user',
          label: isKh ? 'កាមេរ៉ាមុខ (Front Camera)' : 'Front Camera',
          facingMode: 'user',
        },
      ];
    }

    if (!Array.isArray(rawDevices) || rawDevices.length === 0) return [];

    const clean = [];
    const seenLabels = new Set();
    for (const cam of rawDevices) {
      const label = cam.label || '';
      // Exclude redundant iOS compound virtual cameras (Triple Camera, Dual Wide, etc.)
      if (/triple|dual wide|ultra wide|telephoto/i.test(label)) continue;
      const simplified = label.replace(/\([0-9a-f]{4}:[0-9a-f]{4}\)/i, '').trim();
      if (!seenLabels.has(simplified)) {
        seenLabels.add(simplified);
        clean.push({
          id: cam.id || cam.deviceId,
          label: simplified || `Camera ${clean.length + 1}`,
          facingMode: /front|user|selfie/i.test(label) ? 'user' : 'environment',
        });
      }
    }

    return clean.length > 0
      ? clean
      : rawDevices.map((d, i) => ({
          id: d.id || d.deviceId,
          label: d.label || `Camera ${i + 1}`,
          facingMode: 'environment',
        }));
  }, [isIOS, isMobileDevice, isKh]);

  // Ensure <video> element has proper attributes on iOS Safari and mobile WebViews
  const applyMobileVideoAttributes = useCallback((elementId) => {
    try {
      const container = document.getElementById(elementId);
      if (!container) return;
      const video = container.querySelector('video');
      if (video) {
        // Crucial for iOS Safari inline playback without taking over fullscreen
        video.setAttribute('playsinline', 'true');
        video.setAttribute('webkit-playsinline', 'true');
        video.setAttribute('muted', 'true');
        video.setAttribute('autoplay', 'true');
        video.playsInline = true;
        video.muted = true;
        video.autoplay = true;

        const playVideo = () => {
          video.play().catch((err) => {
            console.warn('Video play onloadedmetadata catch:', err);
          });
        };

        if (video.readyState >= 1) {
          playVideo();
        } else {
          video.addEventListener('loadedmetadata', playVideo, { once: true });
        }

        if (video.paused) {
          video.play().catch(() => {});
        }
      }
    } catch (err) {
      console.warn('applyMobileVideoAttributes warning:', err);
    }
  }, []);

  // Safe stop with clean MediaStream lifecycle
  const stopScanner = useCallback(async () => {
    if (isStoppingRef.current) return;
    isStoppingRef.current = true;

    if (observerRef.current) {
      try {
        observerRef.current.disconnect();
      } catch {
        // ignore
      }
      observerRef.current = null;
    }

    // 1. Turn off torch if active
    if (torchOn) {
      try {
        if (activeTrackRef.current && typeof activeTrackRef.current.applyConstraints === 'function') {
          await activeTrackRef.current.applyConstraints({ advanced: [{ torch: false }] });
        }
      } catch {
        // ignore
      }
      setTorchOn(false);
    }

    // 2. Explicitly stop and release all MediaStream tracks before requesting a new stream
    try {
      if (activeTrackRef.current) {
        try {
          activeTrackRef.current.stop();
        } catch {}
        activeTrackRef.current = null;
      }
      if (activeStreamRef.current && typeof activeStreamRef.current.getTracks === 'function') {
        activeStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        activeStreamRef.current = null;
      }
      const container = document.getElementById(scannerId);
      const videos = container ? container.querySelectorAll('video') : document.querySelectorAll(`#${scannerId} video`);
      videos.forEach((vid) => {
        if (vid.srcObject && typeof vid.srcObject.getTracks === 'function') {
          vid.srcObject.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch {}
          });
          vid.srcObject = null;
        }
        try {
          vid.pause();
        } catch {}
        vid.removeAttribute('src');
        try {
          vid.load();
        } catch {}
      });
    } catch (err) {
      console.warn('Clean track stop error:', err);
    }

    // 3. Stop Html5Qrcode instance
    const instance = scannerRef.current;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        await instance.clear();
      } catch (err) {
        console.warn('Scanner stop warn:', err);
      } finally {
        scannerRef.current = null;
        setIsScanning(false);
      }
    }

    setHasTorch(false);
    setTorchOn(false);
    isStoppingRef.current = false;
  }, [scannerId, torchOn]);

  // Handle scanned decoded text
  const handleDecodedText = useCallback((decodedText) => {
    if (!decodedText) return;
    const clean = String(decodedText).trim();
    if (!clean) return;

    playBeepSound();
    if (navigator.vibrate) {
      try {
        navigator.vibrate([60, 40, 60]);
      } catch {
        // ignore
      }
    }

    setLastScannedText(clean);
    setShowScanCompleteModal(true);
    setScanHistory((prev) => {
      const filtered = prev.filter((item) => item.code !== clean);
      return [{ code: clean, timestamp: new Date().toLocaleTimeString() }, ...filtered].slice(0, 8);
    });

    // Pause live scanner while modal is displayed to avoid repetitive scanning/beeps
    if (scannerRef.current && typeof scannerRef.current.pause === 'function') {
      try {
        scannerRef.current.pause(true);
        setIsPaused(true);
      } catch (err) {
        console.debug('Pause scanner error:', err);
      }
    }
  }, []);

  // Start scanner with device-aware constraints & reliable mobile support
  const startScanner = useCallback(
    async (targetDeviceId = null, targetFacing = null) => {
      if (isStartingRef.current) return;
      isStartingRef.current = true;

      try {
        // Teardown previous stream cleanly first
        await stopScanner();
        setIsLoading(true);
        setErrorMsg(null);
        setIsPaused(false);

        // Check secure context and camera capability
        const isSecure = isSecureCameraContext();
        const hasMediaDevices = hasMediaDevicesSupport();

<<<<<<< HEAD
        if (!isSecure || !hasMediaDevices) {
=======
        if (!isSecure && !hasMediaDevices) {
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
          setIsLoading(false);
          setIsScanning(false);
          setErrorMsg(isKh
            ? 'Apple iOS តម្រូវឱ្យប្រើ HTTPS ដើម្បីបើកកាមេរ៉ាផ្សាយផ្ទាល់លើ Wi-Fi (http://...)។ សូមចុច «📸 បើកកាមេរ៉ា iPhone ស្កេន» ខាងក្រោមដើម្បីថតស្កេនភ្លាមៗ (ដំណើរការ 100% លើ HTTP) ឬដំណើរការ "npm run dev:https" នៅលើកុំព្យូទ័រ។'
<<<<<<< HEAD
            : 'Live camera scanning needs a trusted HTTPS connection and camera permission. On iPhone, open this page in Safari and allow Camera access. You can also try Scan Photo below.');
=======
            : 'Apple iOS requires HTTPS for live camera streaming over Wi-Fi (http://...). Tap "📸 Open iPhone Camera & Scan" below to snap and scan directly (works 100% on HTTP!), or run "npm run dev:https" on your PC.');
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
          return;
        }

        // Handle facing mode resolution
        let requestedFacing = targetFacing;
        let requestedDeviceId = targetDeviceId;

        if (targetDeviceId === 'environment' || targetDeviceId === 'user') {
          requestedFacing = targetDeviceId;
          requestedDeviceId = null;
        }

        // Prioritize rear camera on mobile phones; default to webcam on laptops
        const defaultFacing = (isMobileDevice || isIOS || deviceType !== 'laptop-pc') ? 'environment' : 'user';
        const activeFacing = requestedFacing || facingModeRef.current || defaultFacing;
        facingModeRef.current = activeFacing;
        setFacingMode(activeFacing);
        setSelectedCameraId(activeFacing);

        // Set up synchronous MutationObserver on container so video elements get iOS playsinline immediately
        const container = document.getElementById(scannerId);
        if (container) {
          const applyAttrs = (vid) => {
            if (!vid) return;
            vid.setAttribute('playsinline', 'true');
            vid.setAttribute('webkit-playsinline', 'true');
            vid.setAttribute('muted', 'true');
            vid.setAttribute('autoplay', 'true');
            vid.playsInline = true;
            vid.muted = true;
            vid.autoplay = true;
            if (vid.paused) {
              vid.play().catch(() => {});
            }
          };
          const existingVid = container.querySelector('video');
          if (existingVid) applyAttrs(existingVid);

          if (observerRef.current) {
            observerRef.current.disconnect();
          }
          observerRef.current = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
              for (const node of mutation.addedNodes) {
                if (node.nodeName === 'VIDEO') {
                  applyAttrs(node);
                } else if (node.querySelectorAll) {
                  node.querySelectorAll('video').forEach(applyAttrs);
                }
              }
            }
          });
          observerRef.current.observe(container, { childList: true, subtree: true });
        }

        const instance = new Html5Qrcode(scannerId, {
          formatsToSupport: SUPPORTED_RETAIL_FORMATS,
          verbose: false,
          useBarCodeDetectorIfSupported: false, // Disabled for iOS WebKit compatibility; uses rock-solid cross-platform ZXing engine
          experimentalFeatures: {
            useBarCodeDetectorIfSupported: false,
          },
        });
        scannerRef.current = instance;

        // Wide rectangular scanning bounding box (optimized for fast 1D retail barcodes + 2D QR decoding on iOS)
        const scanConfig = {
          fps: 15,
          disableFlip: false,
          qrbox: calculateQrBox,
        };

        let started = false;

        // On desktop PC with an explicitly selected deviceId (not mobile/iOS), attempt deviceId first
        if (requestedDeviceId && !isIOS && !isMobileDevice) {
          try {
            await instance.start(
              requestedDeviceId,
              scanConfig,
              handleDecodedText,
              () => {}
            );
            started = true;
          } catch (devErr) {
<<<<<<< HEAD
            if (/NotAllowed|PermissionDenied|SecurityError/i.test(String(devErr?.name || devErr))) throw devErr;
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
            console.warn('Direct deviceId start failed, auto-falling back to facingMode:', devErr);
          }
        }

        // Targeted camera startup cascade (DO NOT flip from rear environment to front user)
        if (!started) {
          // Attempt 1: Standard facingMode object { facingMode: activeFacing } (Supported natively by iOS Safari)
          try {
            await instance.start(
              { facingMode: activeFacing },
              scanConfig,
              handleDecodedText,
              () => {}
            );
            started = true;
          } catch (err1) {
<<<<<<< HEAD
            if (/NotAllowed|PermissionDenied|SecurityError/i.test(String(err1?.name || err1))) throw err1;
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
            console.warn('Attempt 1 standard facingMode failed:', err1);
          }

          // Attempt 2: Exact facingMode constraint (Non-iOS only; iOS multi-camera arrays reject 'exact')
          if (!started && !isIOS) {
            try {
              await instance.start(
                { facingMode: { exact: activeFacing } },
                scanConfig,
                handleDecodedText,
                () => {}
              );
              started = true;
            } catch (err2) {
<<<<<<< HEAD
            if (/NotAllowed|PermissionDenied|SecurityError/i.test(String(err2?.name || err2))) throw err2;
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
              console.warn('Attempt 2 exact facingMode failed:', err2);
            }
          }

          // Attempt 3: Enumerate devices to pick appropriate physical camera
          if (!started && navigator?.mediaDevices?.enumerateDevices) {
            try {
              const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
              const videoDevices = devices.filter((d) => d.kind === 'videoinput');
              let matchedCam = null;
              if (activeFacing === 'environment') {
                matchedCam =
                  videoDevices.find((d) => /back|rear|environment/i.test(d.label)) ||
                  videoDevices.find((d) => !/front|user|selfie/i.test(d.label));
              } else {
                matchedCam = videoDevices.find((d) => /front|user|selfie/i.test(d.label));
              }

              if (matchedCam && matchedCam.deviceId) {
                await instance.start(
                  matchedCam.deviceId,
                  scanConfig,
                  handleDecodedText,
                  () => {}
                );
                started = true;
              }
            } catch (err3) {
<<<<<<< HEAD
            if (/NotAllowed|PermissionDenied|SecurityError/i.test(String(err3?.name || err3))) throw err3;
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
              console.warn('Attempt 3 enumerated deviceId failed:', err3);
            }
          }

          // Attempt 4: Fallback to opposite facingMode if requested camera fails
          if (!started) {
            try {
              const fallbackFacing = activeFacing === 'environment' ? 'user' : 'environment';
              await instance.start(
                { facingMode: fallbackFacing },
                scanConfig,
                handleDecodedText,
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
              ? (isKh ? 'មិនអាចបើកកាមេរ៉ាក្រោយបានទេ។ សូមពិនិត្យសិទ្ធិអនុញ្ញាតក្នុង Browser Settings។' : 'Could not start rear camera. Please check camera permission in browser settings.')
              : (isKh ? 'មិនអាចបើកកាមេរ៉ាមុខបានទេ។' : 'Could not start front camera.')
          );
        }

        setIsScanning(true);
        setIsLoading(false);
        applyMobileVideoAttributes(scannerId);

        // Continuous autofocus for modern phones (especially iPhone Pro macro/autofocus)
        const videoEl = document.querySelector(`#${scannerId} video`);
        const stream = videoEl?.srcObject;
        const track = stream?.getVideoTracks?.()[0];
        activeTrackRef.current = track || null;
        activeStreamRef.current = stream || null;

        if (track && typeof track.applyConstraints === 'function') {
          try {
            const caps = typeof track.getCapabilities === 'function' ? track.getCapabilities() : {};
            if (caps?.focusMode && Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
              await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
            }
          } catch (focusErr) {
            console.debug('Autofocus continuous constraint not applied:', focusErr);
          }
        }

        // Torch inspection
        let torchSupported = false;
        if (track && typeof track.getCapabilities === 'function') {
          try {
            const caps = track.getCapabilities() || {};
            torchSupported = Boolean(caps.torch);
          } catch (e) {
            console.warn('Track getCapabilities error:', e);
          }
        }
        if (!torchSupported && typeof instance.getRunningTrackCameraCapabilities === 'function') {
          try {
            const caps = instance.getRunningTrackCameraCapabilities();
            torchSupported = Boolean(caps?.torchFeature?.()?.isSupported?.());
          } catch {
            // ignore
          }
        }
        setHasTorch(torchSupported);
        setTorchOn(false);

        // Refresh and sanitize camera list safely AFTER permission is granted
        try {
<<<<<<< HEAD
          const refreshedList = await listActiveCameraDevices();
=======
          const refreshedList = await Html5Qrcode.getCameras();
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
          const sanitized = sanitizeCameraList(refreshedList);
          setCameras(sanitized);
        } catch {
          const sanitized = sanitizeCameraList([]);
          setCameras(sanitized);
        }
      } catch (err) {
        console.error('Camera startup error:', err);
        setIsLoading(false);
        setIsScanning(false);
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMsg(isKh
            ? 'សូមអនុញ្ញាតការប្រើប្រាស់កាមេរ៉ាក្នុង browser ដើម្បីស្កេន ឬចុច «ស្កេនពីរូបថត» ខាងក្រោម។'
            : 'Camera permission denied. Please allow camera access in browser settings, or tap "Snap Photo to Scan" below.');
        } else if (name === 'OverconstrainedError') {
          setErrorMsg(isKh
            ? 'កាមេរ៉ាមិនគាំទ្រការកំណត់នេះទេ។ សូមចុចប្តូរកាមេរ៉ា ឬស្កេនពីរូបថត។'
            : 'The requested camera settings are not supported on this device. Please switch camera or snap a photo.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorMsg(isKh
            ? 'រកមិនឃើញកាមេរ៉ានៅលើឧបករណ៍នេះទេ។ អ្នកអាចប្រើម៉ាស៊ីនស្កេន USB ឬថតរូបភាពស្កេនខាងក្រោម។'
            : 'No camera detected on this device. You can snap a photo, connect a USB scanner, or enter the code manually.');
        } else {
          setErrorMsg(err?.message || (isKh ? 'មិនអាចបើកកាមេរ៉ាបានទេ។ សូមចុច «ស្កេនពីរូបថត» ឬបញ្ចូលកូដដោយផ្ទាល់។' : 'Camera failed to start. Tap "Snap Photo to Scan" below or enter the code manually.'));
        }
      } finally {
        isStartingRef.current = false;
      }
    },
    [scannerId, stopScanner, deviceType, handleDecodedText, isKh, applyMobileVideoAttributes, sanitizeCameraList, isIOS, isMobileDevice]
  );

  // Initial camera mount
  useEffect(() => {
<<<<<<< HEAD
    if (isIOS) {
      setIsLoading(false);
      return () => { stopScanner(); };
    }
=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
    const t = setTimeout(() => {
      startScanner();
    }, 80);
    return () => {
      clearTimeout(t);
      stopScanner();
    };
<<<<<<< HEAD
  }, [startScanner, stopScanner, isIOS]);
=======
  }, [startScanner, stopScanner]);
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278

  // USB Barcode Scanner hardware listener (Rapid typing ending with Enter)
  useEffect(() => {
    let buffer = '';
    let lastKeyTime = Date.now();

    const handleKeyDown = (e) => {
      // Don't intercept if user is actively typing in a form input
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
        return;
      }

      const currentTime = Date.now();
      const timeDiff = currentTime - lastKeyTime;
      lastKeyTime = currentTime;

      if (e.key === 'Enter') {
        if (buffer.length >= 3) {
          handleDecodedText(buffer.trim());
          buffer = '';
        }
      } else if (e.key.length === 1) {
        if (timeDiff > 120) {
          buffer = e.key;
        } else {
          buffer += e.key;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleDecodedText]);

  // Switch camera dropdown
  const handleCameraChange = async (e) => {
    const camId = e.target.value;
    setSelectedCameraId(camId);
    if (camId === 'environment' || camId === 'user') {
      setFacingMode(camId);
      facingModeRef.current = camId;
      await startScanner(null, camId);
    } else if (camId) {
      await startScanner(camId);
    }
  };

  // Flip front/rear camera (Works on all mobile devices via facingMode toggle and camera cycle)
  const handleFlipCamera = async () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    facingModeRef.current = nextFacing;
    setSelectedCameraId(nextFacing);
    await startScanner(null, nextFacing);
  };

  // Toggle torch / flash with direct track constraint control and graceful iOS Safari handling
  const handleToggleTorch = async () => {
    const track = activeTrackRef.current || document.querySelector(`#${scannerId} video`)?.srcObject?.getVideoTracks?.()[0];
    if (!track) return;

    // iOS Safari does not support ImageCapture/WebRTC torch API natively
    const caps = typeof track.getCapabilities === 'function' ? track.getCapabilities() : null;
    if (!caps?.torch) {
      setHasTorch(false);
      setTorchOn(false);
      setTorchNotice(isKh
        ? 'ពិលកាមេរ៉ាមិនគាំទ្រលើ browser នេះទេ (iOS Safari មិនគាំទ្រ WebRTC Flash)'
        : 'Flashlight / Torch is not supported on iOS Safari (Apple WebKit limitation).');
      setTimeout(() => setTorchNotice(null), 3500);
      return;
    }

    const nextTorch = !torchOn;
    let applied = false;

    try {
      await track.applyConstraints({
        advanced: [{ torch: nextTorch }],
      });
      applied = true;
    } catch (err) {
      console.warn('Track applyConstraints torch failed:', err);
      if (err.name === 'NotSupportedError' || err.name === 'OverconstrainedError') {
        setHasTorch(false);
        setTorchOn(false);
        setTorchNotice(isKh
          ? 'Browser នេះមិនគាំទ្រការបញ្ជាពិលទេ (NotSupportedError)'
          : 'Flashlight control is not supported on this browser (iOS Safari).');
        setTimeout(() => setTorchNotice(null), 3500);
        return;
      }
    }

    if (!applied && scannerRef.current && typeof scannerRef.current.applyVideoConstraints === 'function') {
      try {
        await scannerRef.current.applyVideoConstraints({
          advanced: [{ torch: nextTorch }],
        });
        applied = true;
      } catch (err) {
        console.warn('instance.applyVideoConstraints torch failed:', err);
        if (err.name === 'NotSupportedError' || err.name === 'OverconstrainedError') {
          setHasTorch(false);
          setTorchOn(false);
          setTorchNotice(isKh
            ? 'Browser នេះមិនគាំទ្រការបញ្ជាពិលទេ (NotSupportedError)'
            : 'Flashlight control is not supported on this browser (iOS Safari).');
          setTimeout(() => setTorchNotice(null), 3500);
          return;
        }
      }
    }

    if (applied) {
      setTorchOn(nextTorch);
    }
  };

  // File Upload / Direct Camera Photo Scanner
  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsLoading(true);
      setErrorMsg(null);
      await stopScanner();

      const fileScanner = new Html5Qrcode(scannerId, {
        formatsToSupport: SUPPORTED_RETAIL_FORMATS,
        verbose: false,
      });

      const decodedResult = await scanFileOptimized(fileScanner, file);
      try {
        await fileScanner.clear();
      } catch {
        // ignore
      }

      setIsLoading(false);
      handleDecodedText(decodedResult);
    } catch (err) {
      setIsLoading(false);
      console.warn('Image scan failed:', err);
      setErrorMsg(isKh
        ? 'មិនអាចស្កេនកូដពីរូបភាពនេះបានទេ។ សូមព្យាយាមថតរូបភាពឱ្យកាន់តែជិត និងច្បាស់ ឬបញ្ចូលកូដដោយផ្ទាល់។'
        : 'Could not detect barcode or QR in this image. Please take a closer, well-lit photo or enter the code manually.');
    } finally {
      if (e.target) {
        e.target.value = '';
      }
    }
  };

  // Manual code submission
  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleDecodedText(manualCode.trim());
    setManualCode('');
  };

  // Database Lookup for Scanned Code
  const matchedEntity = useMemo(() => {
    if (!lastScannedText) return null;
    const target = lastScannedText.trim().toUpperCase();

    // 1. Look for matching physical shelf slot in db.blocks
    const blockMatch = (db?.blocks || []).find((b) => {
      const bCode = String(b.code || b.locationCode || '').trim().toUpperCase();
      const bBar = String(b.barcode || '').trim().toUpperCase();
      return bCode === target || bBar === target;
    });

    // 2. Look for matching location code in db.locationCodes
    const locCodeMatch = (db?.locationCodes || []).find((l) => {
      const lCode = String(l.code || l.fullCode || '').trim().toUpperCase();
      const lBar = String(l.barcode || '').trim().toUpperCase();
      return lCode === target || lBar === target;
    });

    // 3. Look for matching product
    const productMatch = (db?.products || []).find((p) => {
      const sku = String(p.sku || '').trim().toUpperCase();
      const bar = String(p.barcode || '').trim().toUpperCase();
      return sku === target || bar === target;
    });

    if (blockMatch || locCodeMatch) {
      const loc = locCodeMatch || blockMatch;
      const targetLocCode = loc.code || loc.locationCode || target;
      const parsed = parseLocationCode(targetLocCode);
      const cat = parsed?.categoryInfo || getCategoryInfo(parsed?.category || loc.zone || loc.category);
      const linkedInfo = findLinkedStockRoomInfo(targetLocCode, blockMatch, db);
      return {
        type: 'LOCATION',
        code: targetLocCode,
        block: blockMatch,
        locCode: locCodeMatch,
        parsed,
        category: cat?.en || loc.categoryDesc || loc.zone || 'Store Location',
        isStockRoom: (loc.area || '').toUpperCase() === 'STOCK_ROOM' || String(targetLocCode).startsWith('SR-'),
        linkedStore: loc.linkedStoreLocation || loc.linkedStoreLocations,
        linkedStock: loc.linkedStockRoom || loc.stockRoomLocation,
        linkedInfo,
      };
    }

    if (productMatch) {
      // Find where this product is located in db.blocks
      const slot = (db?.blocks || []).find((b) => b.productId === productMatch.id || b.assignedProductSku === productMatch.sku);
      const slotCode = slot ? (slot.code || slot.locationCode) : null;
      const linkedInfo = slotCode ? findLinkedStockRoomInfo(slotCode, slot, db) : null;
      return {
        type: 'PRODUCT',
        code: target,
        product: productMatch,
        slot,
        linkedInfo,
      };
    }

    // Try parsing as standard location code even if not in DB yet
    const parsed = parseLocationCode(target);
    if (parsed && parsed.isValid) {
      const linkedInfo = findLinkedStockRoomInfo(target, null, db);
      return {
        type: 'LOCATION_UNREGISTERED',
        code: target,
        parsed,
        category: parsed.categoryInfo?.en || 'Standard Location Code',
        linkedInfo,
      };
    }

    return {
      type: 'RAW_CODE',
      code: target,
      linkedInfo: findLinkedStockRoomInfo(target, null, db),
    };
  }, [lastScannedText, db]);

  // Modal & Navigation Handlers
  const handleCloseModal = useCallback(() => {
    setShowScanCompleteModal(false);
    if (scannerRef.current && typeof scannerRef.current.resume === 'function') {
      try {
        scannerRef.current.resume();
        setIsPaused(false);
      } catch {
        startScanner();
      }
    }
  }, [startScanner]);

  const handleScanAnother = useCallback(() => {
    setShowScanCompleteModal(false);
    setLastScannedText('');
    if (scannerRef.current && typeof scannerRef.current.resume === 'function') {
      try {
        scannerRef.current.resume();
        setIsPaused(false);
      } catch {
        startScanner();
      }
    }
  }, [startScanner]);

  const handleApplyToLocations = useCallback(async (codeToApply) => {
    const code = codeToApply || lastScannedText;
    if (!code) return;
    setShowScanCompleteModal(false);
    await stopScanner();
    if (onApplyScan) {
      onApplyScan(code);
    } else if (applyScanToLocations) {
      applyScanToLocations(code);
    } else if (onBack) {
      onBack();
    }
  }, [lastScannedText, stopScanner, onApplyScan, applyScanToLocations, onBack]);

  const handleViewLocationProducts = useCallback(async (codeToView) => {
    const code = codeToView || matchedEntity?.slot?.code || matchedEntity?.code || lastScannedText;
    if (!code) return;
    setShowScanCompleteModal(false);
    await stopScanner();
    if (viewLocationProducts) {
      viewLocationProducts(code);
    }
  }, [matchedEntity, lastScannedText, stopScanner, viewLocationProducts]);

  const handleOpenLocationDetail = useCallback(async (locCode) => {
    const code = locCode || matchedEntity?.slot?.code || matchedEntity?.code || lastScannedText;
    if (!code) return;
    await stopScanner();
    setShowScanCompleteModal(false);

    const clean = code.trim().toUpperCase();
    const cleanWithoutBg = clean.replace(/^BG\d+[-_]/i, '');
    const foundBlock =
      (db?.blocks || []).find((b) => {
        const bc = String(b.code || b.locationCode || '').trim().toUpperCase();
        return bc === clean || bc.replace(/^BG\d+[-_]/i, '') === cleanWithoutBg;
      }) ||
      matchedEntity?.block ||
      matchedEntity?.slot ||
      { id: `loc-${clean}`, code, locationCode: code };

    setSelectedBlockForModal(foundBlock);
  }, [db, matchedEntity, lastScannedText, stopScanner]);

  const handleCopyCode = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="scanner-page-container w-full max-w-6xl mx-auto px-3 sm:px-6 py-4 space-y-6 animate-fade-in text-slate-800 dark:text-slate-100">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack || (() => window.history.back())}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-bold border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            title="Back"
          >
            <ArrowLeft size={16} />
            <span>{isKh ? 'ត្រឡប់ក្រោយ' : 'Back to Locations'}</span>
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-black flex items-center gap-2">
              <span>📷</span>
              <span>{isKh ? 'ម៉ាស៊ីនស្កេនបារកូដ & QR' : 'Universal Barcode & QR Scanner'}</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isKh
                ? 'ដំណើរការលើទូរស័ព្ទ កុំព្យូទ័រយួរដៃ និងថេប្លេត (កាមេរ៉ា, ឯកសាររូបភាព ឬម៉ាស៊ីនស្កេន USB)'
                : 'Optimized for Phone, Tablet, Laptop & Desktop (Live Camera, Photo Upload, or USB Gun Scanner)'}
            </p>
          </div>
        </div>

        {/* Device Mode Badge */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
            {deviceType === 'phone' && <Smartphone size={14} />}
            {deviceType === 'tablet' && <Tablet size={14} />}
            {deviceType === 'laptop-pc' && <Laptop size={14} />}
            <span>
              {deviceType === 'phone' ? 'Phone Mode' : deviceType === 'tablet' ? 'Tablet Mode' : 'PC & Laptop Mode'}
            </span>
          </span>
          <span className="text-xs text-slate-400 hidden sm:inline">● Ready</span>
        </div>
      </div>

      {/* Main 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Live Camera Viewfinder & Hardware Controls */}
        <div className="lg:col-span-7 space-y-4">
          {/* Mobile / iOS HTTPS Guidance Banner if running on insecure HTTP */}
          {(isIOS || isMobileDevice) && !isSecureCameraContext() && (
            <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5">
              <span className="text-base shrink-0">ℹ️</span>
              <div className="flex-1 leading-relaxed">
                <strong className="block font-bold mb-0.5">
                  {isKh ? 'ព័ត៌មានសម្រាប់អ្នកប្រើប្រាស់ទូរស័ព្ទ / iOS Safari:' : 'Notice for Mobile & iOS Users:'}
                </strong>
                <span>
                  {isKh
                    ? 'Apple iOS បិទកាមេរ៉ាផ្សាយផ្ទាល់លើ HTTP (http://...)។ អ្នកអាចចុច «📸 ស្កេនពីរូបថត / បើកកាមេរ៉ា iPhone» ខាងក្រោមដើម្បីថតស្កេនភ្លាមៗ (ដំណើរការ 100% លើ HTTP) ឬដំណើរការ "npm run dev:https" នៅលើកុំព្យូទ័រ ដើម្បីបើកកាមេរ៉ាផ្ទាល់លើ HTTPS។'
                    : 'Apple iOS restricts live video streaming over plain HTTP. Tap "📸 Open iPhone Camera" below to launch native camera directly (works 100% on HTTP!), or launch with "npm run dev:https" on your PC.'}
                </span>
              </div>
            </div>
          )}

          <div className="relative overflow-hidden rounded-3xl border border-slate-300 dark:border-slate-800 bg-slate-950 shadow-2xl">
            {/* Viewfinder Header Controls Overlay */}
            <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 bg-slate-900/80 backdrop-blur-md px-3 py-2 rounded-2xl border border-white/10 text-white text-xs">
              {/* Camera selection dropdown */}
              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                <Camera size={14} className="text-emerald-400 shrink-0" />
                {cameras.length > 0 ? (
                  <select
                    value={selectedCameraId || (facingMode === 'user' ? 'user' : 'environment')}
                    onChange={handleCameraChange}
                    className="bg-transparent text-white text-xs font-semibold outline-none truncate max-w-[190px] cursor-pointer"
                  >
                    {cameras.map((cam, idx) => (
                      <option key={cam.id} value={cam.id} className="bg-slate-900 text-white">
                        {cam.label || `Camera ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="truncate text-slate-300">
                    {deviceType === 'laptop-pc' ? 'Default Webcam' : facingMode === 'environment' ? 'Rear / Back Camera' : 'Front Camera'}
                  </span>
                )}
              </div>

              {/* Action buttons */}
              <div className="flex items-center gap-1.5 shrink-0">
                {/* Always-visible Flip Camera Button for phones, tablets & webcams */}
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition text-white"
                  title={facingMode === 'environment' ? 'Flip to Front Camera' : 'Flip to Back Camera'}
                >
                  <FlipHorizontal size={14} className="text-emerald-400" />
                </button>

                {hasTorch ? (
                  <button
                    type="button"
                    onClick={handleToggleTorch}
                    className={`p-1.5 rounded-lg transition ${
                      torchOn ? 'bg-amber-400 text-slate-950 font-bold' : 'bg-white/10 text-white hover:bg-white/20'
                    }`}
                    title="Toggle Flash / Torch"
                  >
                    <Flashlight size={14} />
                  </button>
                ) : isMobileDevice || isIOS ? (
                  <button
                    type="button"
                    onClick={() => {
                      setTorchNotice(isKh
                        ? 'ពិលកាមេរ៉ាមិនគាំទ្រលើ browser នេះទេ (iOS Safari មិនគាំទ្រ WebRTC Flash)'
                        : 'Flashlight is not supported on iOS Safari (Apple WebKit limitation).');
                      setTimeout(() => setTorchNotice(null), 3500);
                    }}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition text-slate-400 cursor-pointer"
                    title="Flashlight not supported on iOS Safari"
                  >
                    <Flashlight size={14} className="opacity-40" />
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => startScanner(selectedCameraId)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition text-white"
                  title="Reload Camera Stream"
                >
                  <RefreshCw size={14} />
                </button>
              </div>
            </div>

            {/* Html5Qrcode video mounting element */}
            <div className="min-h-[300px] sm:min-h-[360px] flex items-center justify-center relative bg-black">
              {/* Informative Torch Notice Overlay */}
              {torchNotice && (
                <div className="absolute top-14 left-4 right-4 z-30 flex items-center justify-center p-2 rounded-xl bg-amber-500/95 text-slate-950 font-bold text-xs shadow-lg animate-fade-in text-center">
                  <span>💡 {torchNotice}</span>
                </div>
              )}

              <div
                id={scannerId}
                className="w-full flex items-center justify-center overflow-hidden [&_video]:w-full [&_video]:h-auto [&_video]:max-h-[62vh] [&_video]:object-contain"
              />

              {/* Aiming Reticle Overlay (Laser & Guide Frame) */}
              {!errorMsg && !isLoading && isScanning && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                  <div className="relative w-[90%] max-w-[360px] h-[210px] rounded-2xl border-2 border-emerald-400/70 shadow-[0_0_20px_rgba(16,185,129,0.35)] flex flex-col justify-between p-2">
                    {/* Corner markers */}
                    <span className="absolute -top-1 -left-1 h-5 w-5 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg" />
                    <span className="absolute -top-1 -right-1 h-5 w-5 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg" />
                    <span className="absolute -bottom-1 -left-1 h-5 w-5 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg" />
                    <span className="absolute -bottom-1 -right-1 h-5 w-5 border-b-4 border-r-4 border-emerald-400 rounded-br-lg" />

                    {/* Animated Scan Line */}
                    <div className="scanner-laser-line pointer-events-none absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_8px_#10b981]" />

                    <div className="w-full text-center mt-auto">
                      <span className="inline-block rounded-full bg-black/60 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300 backdrop-blur-xs">
                        {isKh
                          ? 'តម្រង់បារកូដ ឬ QR ក្នុងប្រអប់ (កាន់ចម្ងាយ 15–20 cm លើ iPhone Pro)'
                          : 'Align Barcode or QR within frame (Hold 15–20 cm away for iPhone Pro)'}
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
                    className="px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black transition shadow-xl shadow-emerald-600/30 flex items-center gap-2 active:scale-95 cursor-pointer"
                  >
                    <Camera size={20} />
                    <span>{isKh ? '📷 ចុចទីនេះដើម្បីបើកកាមេរ៉ា' : '📷 Tap to Open Camera'}</span>
                  </button>
                  <p className="text-xs text-slate-400">
                    {isKh ? 'ឬចុច «ស្កេនពីរូបថត» ខាងក្រោម' : 'Or tap "Scan Photo" below'}
                  </p>
                </div>
              )}

              {isLoading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-950/90 text-white gap-3">
                  <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs font-semibold tracking-wide text-slate-300">
                    {isKh ? 'កំពុងបើកកាមេរ៉ា…' : 'Accessing camera device…'}
                  </p>
                </div>
              )}

              {errorMsg && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-950/95 text-white p-6 text-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                    <AlertTriangle size={24} />
                  </div>
                  <h3 className="text-sm font-bold">{isKh ? 'មិនអាចបើកកាមេរ៉ា' : 'Camera Stream Notice'}</h3>
                  <p className="text-xs text-slate-300 max-w-md leading-relaxed">{errorMsg}</p>
                  <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black transition shadow-lg shadow-emerald-600/30 flex items-center gap-2 active:scale-95 cursor-pointer"
                    >
                      <Camera size={16} />
                      <span>{isKh ? '📸 បើកកាមេរ៉ា iPhone ស្កេនភ្លាមៗ' : '📸 Open iPhone Camera & Scan'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => startScanner()}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white text-xs font-bold transition active:scale-95 cursor-pointer"
                    >
                      {isKh ? 'ព្យាយាមម្តងទៀត' : 'Retry Camera'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Viewfinder Guidance Footer */}
            <div className="p-3 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>
                  {isKh
                    ? 'តម្រង់បារកូដ ឬ QR ក្នុងប្រអប់ (កាន់ចម្ងាយ 15–20 cm លើ iPhone Pro)'
                    : 'Align Barcode or QR within scanner box (Hold 15–20 cm away for iPhone Pro)'}
                </span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 font-bold border border-emerald-500/30 transition active:scale-95 text-[11px]"
                  title="Flip front or back camera"
                >
                  <FlipHorizontal size={13} />
                  <span>{facingMode === 'environment' ? (isKh ? '📷 ប្ដូរទៅកាមេរ៉ាមុខ' : '📷 Flip to Front Cam') : (isKh ? '📷 ប្ដូរទៅកាមេរ៉ាក្រោយ' : '📷 Flip to Back Cam')}</span>
                </button>
                <span className="font-mono text-[11px] opacity-75 hidden sm:inline">15 FPS · Wide 1D / QR</span>
              </div>
            </div>
          </div>

          {/* Quick Universal Input Methods (Photo Upload & Manual USB Gun) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* File / Photo Upload */}
            <label className="flex items-center gap-3 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm cursor-pointer hover:border-emerald-500 transition group">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileUpload}
                className="hidden"
              />
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-500 group-hover:text-white transition">
                <Upload size={18} />
              </span>
              <div className="min-w-0 flex-1">
                <strong className="block text-xs font-bold">{isKh ? 'ស្កេនពីរូបថត' : 'Scan Photo / Image'}</strong>
                <span className="text-[11px] text-slate-500 truncate block">
                  {isKh ? 'ជ្រើសរើសរូបភាព ឬថតរូប' : 'Upload photo or gallery snapshot'}
                </span>
              </div>
            </label>

            {/* Manual Code Input */}
            <form
              onSubmit={handleManualSubmit}
              className="flex items-center gap-2 p-1.5 pl-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm"
            >
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={isKh ? 'បញ្ចូលកូដដោយផ្ទាល់...' : 'Type or paste code...'}
                className="w-full bg-transparent text-xs outline-none font-mono text-slate-900 dark:text-white placeholder:text-slate-400"
              />
              <button
                type="submit"
                disabled={!manualCode.trim()}
                className="px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs disabled:opacity-40 hover:bg-emerald-500 transition"
              >
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Scanned Result Details & Instant Actions */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-bold flex items-center gap-2">
                <span>🎯</span>
                <span>{isKh ? 'លទ្ធផលស្កេន' : 'Scanned Code Result'}</span>
              </h2>
              {lastScannedText && (
                <button
                  type="button"
                  onClick={() => setLastScannedText('')}
                  className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-white underline"
                >
                  {isKh ? 'សម្អាត' : 'Clear'}
                </button>
              )}
            </div>

            {lastScannedText ? (
              <div className="space-y-4 animate-fade-in">
                {/* Result Card */}
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      {matchedEntity?.type === 'LOCATION'
                        ? 'STORE LOCATION CODE'
                        : matchedEntity?.type === 'PRODUCT'
                        ? 'PRODUCT BARCODE / SKU'
                        : 'DETECTED BARCODE'}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyCode(lastScannedText)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline"
                    >
                      {copied ? <Check size={12} /> : <Copy size={12} />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>

                  <p className="font-mono text-lg font-black text-slate-900 dark:text-white break-all tracking-wide">
                    {lastScannedText}
                  </p>

                  {matchedEntity?.category && (
                    <div className="pt-2 border-t border-emerald-500/20 text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-bold">{isKh ? 'ផ្នែក / ប្រភេទ: ' : 'Zone / Dept: '}</span>
                      <span>{matchedEntity.category}</span>
                    </div>
                  )}

                  {matchedEntity?.product && (
                    <div className="pt-2 border-t border-emerald-500/20 text-xs space-y-1">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {matchedEntity.product.nameEn || matchedEntity.product.name || 'Product'}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        SKU: {matchedEntity.product.sku} · Price: ${matchedEntity.product.price || '0.00'}
                      </div>
                      {matchedEntity.slot && (
                        <div className="text-emerald-600 dark:text-emerald-400 font-bold">
                          📍 Located at: {matchedEntity.slot.code || matchedEntity.slot.locationCode}
                        </div>
                      )}
                    </div>
                  )}

                  {matchedEntity?.linkedInfo?.stockRoomCodes?.length > 0 && (
                    <div className="pt-2 border-t border-emerald-500/20 text-xs">
                      <div className="flex items-center justify-between text-purple-700 dark:text-purple-300 font-bold mb-1">
                        <span className="flex items-center gap-1">
                          <span>🔗</span>
                          <span>{isKh ? 'ឃ្លាំងស្តុកដែលភ្ជាប់ (Stock Room):' : 'Linked Stock Room:'}</span>
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 font-extrabold">
                          ✓ Linked
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1 font-mono text-[11px] font-extrabold">
                        {matchedEntity.linkedInfo.stockRoomCodes.map((sr) => (
                          <span key={sr} className="px-2 py-0.5 rounded bg-purple-100 dark:bg-purple-950/80 border border-purple-300 dark:border-purple-700 text-purple-900 dark:text-purple-200">
                            📦 {sr}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {matchedEntity?.linkedInfo?.linkedStoreCodes?.length > 0 && (
                    <div className="pt-2 border-t border-emerald-500/20 text-xs">
                      <div className="flex items-center justify-between text-sky-700 dark:text-sky-300 font-bold mb-1">
                        <span className="flex items-center gap-1">
                          <span>🏬</span>
                          <span>{isKh ? 'ធ្នើហាងដែលភ្ជាប់ (Store Shelves):' : 'Linked Main Store:'}</span>
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200 font-extrabold">
                          ✓ Linked
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1 font-mono text-[11px] font-extrabold">
                        {matchedEntity.linkedInfo.linkedStoreCodes.map((st) => (
                          <span key={st} className="px-2 py-0.5 rounded bg-sky-100 dark:bg-sky-950/80 border border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-200">
                            🛒 {st}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {matchedEntity?.isStockRoom && (
                    <div className="pt-1 text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                      📦 Stock Room Warehouse Slot
                    </div>
                  )}
                </div>

                {/* Primary Action Buttons */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => handleOpenLocationDetail()}
                    className="w-full py-2.5 px-4 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs transition shadow-md shadow-purple-600/20 flex items-center justify-center gap-1.5 active:scale-[0.98] cursor-pointer"
                  >
                    <MapPin size={14} />
                    <span>{isKh ? 'ព័ត៌មានទីតាំង & ឃ្លាំងភ្ជាប់' : 'Location Details & Refill Info'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const targetLoc = matchedEntity?.slot?.code || matchedEntity?.code || lastScannedText;
                      handleViewLocationProducts(targetLoc);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl border border-emerald-500/40 hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Package size={14} />
                    <span>{isKh ? 'មើលទំនិញនៅទីតាំងនេះ' : 'View Products at this Location'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleApplyToLocations(lastScannedText)}
                    className="w-full py-2 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>{isKh ? 'ស្វែងរកទីតាំងក្នុង Locations' : 'Apply & Search in Locations'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-10 px-4 text-center space-y-2 text-slate-400">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xl">
                  
                </div>
                <p className="text-xs font-semibold">
                  {isKh ? 'មិនទាន់បានស្កេនកូដណាមួយនៅឡើយទេ' : 'No code scanned yet'}
                </p>
                <p className="text-[11px] max-w-xs mx-auto text-slate-500">
                  {isKh
                    ? 'តម្រង់កាមេរ៉ារបស់អ្នកទៅកាន់បារកូដធ្នើ ឬកូដ QR ទំនិញ'
                    : 'Point your camera at a shelf location barcode or product QR label'}
                </p>
              </div>
            )}
          </div>

          {/* Recent Scans History */}
          {scanHistory.length > 0 && (
            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-md space-y-3">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>{isKh ? 'ប្រវត្តិស្កេនថ្មីៗ' : 'Recent Scan History'}</span>
                <span className="text-[11px] text-slate-400 font-mono">{scanHistory.length} items</span>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {scanHistory.map((item, idx) => (
                  <div
                    key={`${item.code}-${idx}`}
                    onClick={() => handleDecodedText(item.code)}
                    className="flex items-center justify-between p-2 rounded-xl text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition border border-transparent hover:border-slate-300 dark:hover:border-slate-700"
                  >
                    <span className="font-mono font-bold truncate max-w-[200px] text-emerald-600 dark:text-emerald-400">
                      {item.code}
                    </span>
                    <span className="text-[10px] text-slate-400">{item.timestamp}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Scan Complete Pop-up Modal Overlay */}
      {showScanCompleteModal && lastScannedText && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl animate-scale-up">
            {/* Modal Header */}
            <div className="sticky top-0 z-10 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 px-5 sm:px-6 py-3.5 sm:py-5 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-xl sm:text-2xl shadow-inner border border-white/20 shrink-0">
                  ✅
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black tracking-tight">
                    {isKh ? 'ការស្កេនបានជោគជ័យ!' : 'Scan Complete!'}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-emerald-100 font-medium">
                    {isKh ? 'កូដត្រូវបានទទួលស្គាល់ដោយជោគជ័យ' : 'Barcode / QR code successfully detected'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseModal}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/25 flex items-center justify-center transition text-white cursor-pointer active:scale-95 shrink-0"
                title={isKh ? 'បិទ' : 'Close'}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-3.5 sm:space-y-5">
              {/* Scanned Code Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                    {matchedEntity?.type === 'LOCATION'
                      ? (isKh ? 'កូដទីតាំងហាង' : 'STORE LOCATION CODE')
                      : matchedEntity?.type === 'PRODUCT'
                      ? (isKh ? 'បារកូដទំនិញ' : 'PRODUCT BARCODE / SKU')
                      : (isKh ? 'កូដដែលបានស្កេន' : 'SCANNED CODE')}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(lastScannedText)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition cursor-pointer"
                  >
                    {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
                    <span>{copied ? (isKh ? 'បានចម្លង' : 'Copied!') : (isKh ? 'ចម្លង' : 'Copy')}</span>
                  </button>
                </div>

                <div className="font-mono text-xl sm:text-2xl font-black text-slate-900 dark:text-white break-all tracking-wide">
                  {lastScannedText}
                </div>

                {/* Location match details */}
                {matchedEntity?.category && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700/60 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                    <span className="text-emerald-500 font-bold">📍</span>
                    <span className="font-bold">{isKh ? 'តំបន់ / ប្រភេទ:' : 'Zone / Dept:'}</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{matchedEntity.category}</span>
                  </div>
                )}

                {/* Product match details */}
                {matchedEntity?.product && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700/60 text-xs space-y-1">
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>📦</span>
                      <span>{matchedEntity.product.nameEn || matchedEntity.product.name || 'Product'}</span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 pl-5">
                      SKU: <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{matchedEntity.product.sku}</span>
                      {matchedEntity.product.price && ` · $${matchedEntity.product.price}`}
                    </div>
                    {matchedEntity.slot && (
                      <div className="text-emerald-600 dark:text-emerald-400 font-bold pl-5 flex items-center gap-1">
                        <span>📍</span>
                        <span>{isKh ? 'ទីតាំងលើធ្នើ:' : 'Assigned Shelf Slot:'} {matchedEntity.slot.code || matchedEntity.slot.locationCode}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Linked Stock Room Channel Section */}
                {matchedEntity?.linkedInfo?.stockRoomCodes?.length > 0 && (
                  <div className="p-3 rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-purple-700 dark:text-purple-300">
                      <span className="flex items-center gap-1.5">
                        <span>🔗</span>
                        <span>{isKh ? 'ឃ្លាំងស្តុកដែលភ្ជាប់ (Stock Room):' : 'Linked Stock Room Reserve:'}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-purple-200 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200 font-extrabold">
                        ✓ Connected
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {matchedEntity.linkedInfo.stockRoomCodes.map((sr) => (
                        <span
                          key={sr}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 text-purple-900 dark:text-purple-100 font-mono font-bold text-xs shadow-sm flex items-center gap-1"
                        >
                          <span>📦</span>
                          <span>{sr}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Linked Store Shelves Section (if a stock room code is scanned) */}
                {matchedEntity?.linkedInfo?.linkedStoreCodes?.length > 0 && (
                  <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold text-sky-700 dark:text-sky-300">
                      <span className="flex items-center gap-1.5">
                        <span>🏬</span>
                        <span>{isKh ? 'ធ្នើហាងដែលភ្ជាប់ (Store Shelves):' : 'Linked Store Sales Shelves:'}</span>
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] bg-sky-200 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200 font-extrabold">
                        ✓ Active Sales Fixture
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {matchedEntity.linkedInfo.linkedStoreCodes.map((st) => (
                        <span
                          key={st}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-100 font-mono font-bold text-xs shadow-sm flex items-center gap-1"
                        >
                          <span>🛒</span>
                          <span>{st}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Stock room indicator */}
                {matchedEntity?.isStockRoom && (
                  <div className="pt-1 text-xs text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1.5">
                    <span>🏭</span>
                    <span>{isKh ? 'ទីតាំងក្នុងឃ្លាំងស្តុក (Stock Room)' : 'Stock Room Warehouse Location'}</span>
                  </div>
                )}
              </div>

              {/* Action Buttons Requested by User */}
              <div className="space-y-2.5">
                {/* 1. Location Details / Info Modal (Just like click info in Location search) */}
                <button
                  type="button"
                  onClick={() => handleOpenLocationDetail()}
                  className="w-full py-3.5 px-4 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-black text-sm sm:text-base transition shadow-lg shadow-purple-600/30 flex items-center justify-center gap-2.5 active:scale-[0.98] cursor-pointer"
                >
                  <MapPin size={18} />
                  <span>{isKh ? 'ព័ត៌មានទីតាំង & ឃ្លាំងភ្ជាប់ (Location Info)' : 'View Location Info & Linked Stock Room'}</span>
                </button>

                {/* 2. View Products at this Location */}
                <button
                  type="button"
                  onClick={() => {
                    const targetLoc = matchedEntity?.slot?.code || matchedEntity?.code || lastScannedText;
                    handleViewLocationProducts(targetLoc);
                  }}
                  className="w-full py-3 px-4 rounded-2xl border-2 border-emerald-500/50 hover:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold text-sm transition flex items-center justify-center gap-2 active:scale-[0.98] cursor-pointer"
                >
                  <Package size={16} />
                  <span>{isKh ? 'មើលទំនិញនៅទីតាំងនេះ' : 'View Products at this Location'}</span>
                </button>

                {/* 3. Apply & Search in Locations */}
                <button
                  type="button"
                  onClick={() => handleApplyToLocations(lastScannedText)}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{isKh ? 'ស្វែងរកទីតាំងក្នុង Locations' : 'Search in Locations List'}</span>
                </button>

                {/* 4. Scan Another Code */}
                <button
                  type="button"
                  onClick={handleScanAnother}
                  className="w-full py-2.5 px-4 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw size={14} />
                  <span>{isKh ? 'ស្កេនកូដផ្សេងទៀត' : 'Scan Another Code'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Location Slot Details Modal (Direct inspection from QR Scan) */}
      {selectedBlockForModal && (
        <LocationDetailModal
          block={selectedBlockForModal}
          db={db}
          act={act}
          onClose={() => setSelectedBlockForModal(null)}
          onViewMore={(locCode) => {
            setSelectedBlockForModal(null);
            if (viewLocationProducts) viewLocationProducts(locCode);
          }}
          onSelectBlock={(b) => setSelectedBlockForModal(b)}
        />
      )}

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
  );
}
