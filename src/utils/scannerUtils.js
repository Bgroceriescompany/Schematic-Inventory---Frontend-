/**
 * Scanner Utilities & iOS WebKit Compatibility Helpers
 * Provides reliable camera lifecycle, inline video polyfills for iOS Safari,
 * dynamic rectangular qrbox calculations, and fast image downscaling for iPhone camera snapshots.
 */

// Synchronously patch document.createElement for video elements so iOS Safari WebKit
// recognizes playsinline and muted immediately before any video.srcObject is attached.
export function installIOSVideoPolyfill() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__iosVideoElementPolyfillInstalled) return;
  window.__iosVideoElementPolyfillInstalled = true;

  const origCreateElement = document.createElement.bind(document);
  document.createElement = function (tagName, options) {
    const el = origCreateElement(tagName, options);
    if (typeof tagName === 'string' && tagName.toLowerCase() === 'video') {
      try {
        el.setAttribute('playsinline', 'true');
        el.setAttribute('webkit-playsinline', 'true');
        el.setAttribute('muted', 'true');
        el.setAttribute('autoplay', 'true');
        el.playsInline = true;
        el.muted = true;
        el.autoplay = true;
      } catch (err) {
        console.debug('installIOSVideoPolyfill attribute set error:', err);
      }
    }
    return el;
  };
}

// Auto-run polyfill once upon module load
installIOSVideoPolyfill();

/**
 * Detects if client is iOS (iPhone, iPad, iPod, or iPadOS desktop mode)
 */
export function isIOSDevice() {
  if (typeof navigator === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

/**
 * Checks if current page is in a secure context (HTTPS or localhost)
 */
export function isSecureCameraContext() {
  if (typeof window === 'undefined') return false;
  return (
    window.isSecureContext ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.protocol === 'https:'
  );
}

/**
 * Checks if navigator.mediaDevices.getUserMedia is available
 */
export function hasMediaDevicesSupport() {
  if (typeof navigator === 'undefined') return false;
  return Boolean(navigator?.mediaDevices?.getUserMedia);
}

<<<<<<< HEAD
// Permission has already been granted by start(); never open another stream here.
export async function listActiveCameraDevices(mediaDevices = navigator.mediaDevices) {
  if (!mediaDevices?.enumerateDevices) return [];
  const devices = await mediaDevices.enumerateDevices();
  return devices.filter(device => device.kind === 'videoinput')
    .map(device => ({ id: device.deviceId, label: device.label }));
}

=======
>>>>>>> 44da3db26ead1f1006817e6ed1f5c02072001278
/**
 * Dynamic rectangular scanning guide box (qrbox)
 * Optimized for wide 1D retail barcodes (Code 128, EAN-13, Code 39)
 * as well as 2D QR codes without distortion.
 */
export function calculateQrBox(viewfinderWidth, viewfinderHeight) {
  const w = Math.min(viewfinderWidth - 20, Math.max(260, Math.floor(viewfinderWidth * 0.88)));
  const h = Math.min(viewfinderHeight - 20, Math.max(160, Math.floor(viewfinderHeight * 0.58)));
  return { width: Math.round(w), height: Math.round(h) };
}

/**
 * Downscales large camera photos (e.g. 12MP/48MP iPhone snapshots)
 * to ~1400px so ZXing can decode rapidly in <100ms without memory limits.
 */
export async function preprocessImageForBarcodeScan(file, maxDimension = 1400) {
  if (!file || typeof window === 'undefined') return file;

  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        if (width <= maxDimension && height <= maxDimension) {
          return resolve(file);
        }

        const ratio = Math.min(maxDimension / width, maxDimension / height);
        const targetW = Math.round(width * ratio);
        const targetH = Math.round(height * ratio);

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(file);

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetW, targetH);

        canvas.toBlob(
          (blob) => {
            if (blob) {
              const downscaledFile = new File([blob], file.name || 'scanned.jpg', {
                type: 'image/jpeg',
                lastModified: Date.now(),
              });
              resolve(downscaledFile);
            } else {
              resolve(file);
            }
          },
          'image/jpeg',
          0.92
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(file);
      };
      img.src = url;
    } catch {
      resolve(file);
    }
  });
}

/**
 * High-performance file scanner with downscale optimization and fallback
 */
export async function scanFileOptimized(fileScanner, file) {
  if (!fileScanner || !file) throw new Error('No scanner or file provided');

  // Attempt 1: Fast downscaled image
  try {
    const optimized = await preprocessImageForBarcodeScan(file, 1400);
    const result = await fileScanner.scanFile(optimized, false);
    if (result) return result;
  } catch (err) {
    console.debug('Downscaled scan attempt failed, trying original file:', err);
  }

  // Attempt 2: Full original file fallback
  return await fileScanner.scanFile(file, false);
}
