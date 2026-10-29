// Serializes camera operations so permission prompts, switches and close cannot
// leave a stale stream running or clear the next scanner's video element.
export function createScannerSession(createScanner) {
  let generation = 0, tail = Promise.resolve(), instance = null, delivered = false;
  const enqueue = task => {
    const result = tail.then(task);
    tail = result.catch(() => {});
    return result;
  };
  const dispose = async () => {
    const old = instance;
    instance = null;
    if (!old) return;
    try { if (old.isScanning) await old.stop(); }
    finally { old.clear(); }
  };
  return {
    get instance() { return instance; },
    stop() { ++generation; return enqueue(dispose); },
    start({ deviceId, facingMode = 'environment', onResult, onReady }) {
      const run = ++generation;
      return enqueue(async () => {
        await dispose();
        if (run !== generation) return;
        delivered = false;
        const current = instance = createScanner();
        const deliver = text => {
          if (run !== generation || delivered || !String(text || '').trim()) return;
          delivered = true;
          onResult(String(text).trim());
        };
        // Explicit device IDs work on phones too; never discard a selected lens.
        const selector = deviceId ? deviceId : { facingMode };
        const camera = deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: facingMode } };
        try {
          try {
            await current.start(selector, {
              fps: 10, disableFlip: false,
              // No qrbox: decode the entire preview, including tall QR and wide barcodes.
              videoConstraints: { ...camera, width: { ideal: 1280 }, height: { ideal: 720 } },
            }, deliver, () => {});
          } catch (error) {
            if (run !== generation) return;
            if (/NotAllowed|PermissionDenied|SecurityError|NotReadable|TrackStart/i.test(String(error?.name || error))) throw error;
            // Older WebKit/webcams may reject optional resolution constraints.
            await current.start(selector, { fps: 10, disableFlip: false }, deliver, () => {});
          }
          if (run !== generation) return;
          await onReady?.(current);
        } catch (error) {
          await dispose();
          if (run === generation) throw error;
        } finally {
          if (run !== generation) await dispose();
        }
      });
    },
    resume() {
      if (!instance) return false;
      instance.resume();
      delivered = false;
      return true;
    },
    scanFile(file, decode) {
      const run = ++generation;
      return enqueue(async () => {
        await dispose();
        if (run !== generation) return;
        instance = createScanner();
        try {
          const text = await decode(instance, file);
          return run === generation ? text : undefined;
        } finally { await dispose(); }
      });
    },
  };
}
