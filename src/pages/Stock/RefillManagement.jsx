import { useState, useEffect, useCallback, useRef } from 'react'
import { useLanguage } from '../../context/LanguageContext'
import { useTheme } from '../../context/ThemeContext'
import { adminLocationCodeAPI, adminProductAPI } from '../../api/api'
import { toLocationArray } from '../../utils/planogramData'
import './RefillManagement.css'

const ORANGE = 'var(--accent)'
const GREEN = 'var(--primary)'

const T = {
  title: { en: 'Refill Management', kh: 'ការគ្រប់គ្រងការបំពេញស្តុក' },
  subtitle: { en: 'Scan products, find stock room location, and track refills', kh: 'ស្កែនផលិតផល ស្វែងរកទីតាំងស្តុក និងតាមដានការបំពេញ' },
  scanBarcode: { en: 'Scan Barcode', kh: 'ស្កែនបារកូដ' },
  searchProduct: { en: 'Search Product or Location', kh: 'ស្វែងរកផលិតផល ឬទីតាំង' },
  storeLocation: { en: 'Store Location', kh: 'ទីតាំងក្នុងហាង' },
  stockRoomLocation: { en: 'Stock Room Location', kh: 'ទីតាំងឃ្លាំងស្តុក' },
  productInfo: { en: 'Product Information', kh: 'ព័ត៌មានផលិតផល' },
  takePhoto: { en: 'Take Photo', kh: 'ថតរូបភាព' },
  confirmRefill: { en: 'Confirm Refill', kh: 'បញ្ជាក់ការបំពេញស្តុក' },
  refillHistory: { en: 'Refill History', kh: 'ប្រវត្តិការបំពេញស្តុក' },
  noStockRoom: { en: 'No stock room linked', kh: 'មិនមានឃ្លាំងស្តុកភ្ជាប់' },
  notFound: { en: 'Location or product not found', kh: 'រកមិនឃើញទីតាំង ឬផលិតផល' },
  refillSuccess: { en: 'Refill confirmed successfully!', kh: 'បានបញ្ជាក់ការបំពេញស្តុកជោគជ័យ!' },
  qty: { en: 'Quantity', kh: 'បរិមាណ' },
  notes: { en: 'Notes', kh: 'កំណត់ចំណាំ' },
  refillBy: { en: 'Refilled by', kh: 'បំពេញដោយ' },
  viewAudit: { en: 'View in Audit Feed', kh: 'មើលក្នុងបញ្ជីសវនកម្ម' },
  cameraAccess: { en: 'Camera Access Required', kh: 'ត្រូវការការប្រើប្រាស់កាមេរ៉ា' },
  enableCamera: { en: 'Please enable camera access to take photos', kh: 'សូមបើកការប្រើប្រាស់កាមេរ៉ាដើម្បីថតរូបភាព' },
}

const t = (key, lang) => T[key]?.[lang] || T[key]?.en || ''

export const RefillManagement = () => {
  const { lang } = useLanguage()
  const { isDark } = useTheme()
  const isKh = lang === 'kh' || lang === 'km'

  const [query, setQuery] = useState('')
  const [selectedLocation, setSelectedLocation] = useState(null)
  const [linkedStockRoom, setLinkedStockRoom] = useState(null)
  const [productInfo, setProductInfo] = useState(null)
  const [locations, setLocations] = useState([])
  const [products, setProducts] = useState([])
  const [refillHistory, setRefillHistory] = useState([])

  const [showCamera, setShowCamera] = useState(false)
  const [capturedPhoto, setCapturedPhoto] = useState(null)
  const [refillQty, setRefillQty] = useState(1)
  const [refillNotes, setRefillNotes] = useState('')

  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)

  // Load locations and products
  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      const [locRes, prodRes] = await Promise.all([
        adminLocationCodeAPI.getAll(),
        adminProductAPI.getAll()
      ])
      setLocations(Array.isArray(locRes?.data) ? locRes.data : [])
      setProducts(Array.isArray(prodRes?.data) ? prodRes.data : [])

      // Load refill history from localStorage
      const history = localStorage.getItem('refill_history')
      if (history) {
        setRefillHistory(JSON.parse(history))
      }
    } catch (err) {
      console.error('Error loading data:', err)
    }
  }

  // Search and select location/product
  const handleSearch = useCallback(() => {
    if (!query.trim()) return

    const needle = query.trim().toUpperCase()

    // Try to find location by code or barcode
    const foundLocation = locations.find(loc =>
      (loc.code || '').toUpperCase().includes(needle) ||
      (loc.barcode || '').toUpperCase() === needle
    )

    if (foundLocation) {
      if (foundLocation.area === 'STOCK_ROOM' || foundLocation.area === 'WAREHOUSE') {
        // User searched/scanned a stock room directly
        setLinkedStockRoom(foundLocation)
        const storeCodes = toLocationArray(foundLocation.linkedStoreLocations || foundLocation.linkedStoreLocation)
        const storeLoc = storeCodes.length > 0
          ? locations.find(l => (storeCodes.includes(l.code) || storeCodes.includes(l.fullCode)) && l.area === 'STORE')
          : null
        setSelectedLocation(storeLoc || foundLocation)
      } else {
        // Main store location
        setSelectedLocation(foundLocation)

        // Find linked stock room location (direct link or reverse link across multiple linked codes)
        const stockRoomCode = (foundLocation.stockRoomLocation || foundLocation.linkedStockRoom || '').trim()
        let stockLoc = null
        if (stockRoomCode) {
          stockLoc = locations.find(l =>
            (l.code === stockRoomCode || l.fullCode === stockRoomCode) &&
            (l.area === 'STOCK_ROOM' || l.area === 'WAREHOUSE')
          )
        }
        if (!stockLoc) {
          stockLoc = locations.find(l => {
            if (l.area !== 'STOCK_ROOM' && l.area !== 'WAREHOUSE') return false
            const linkedList = toLocationArray(l.linkedStoreLocations || l.linkedStoreLocation).map(s => s.toUpperCase())
            const targetCode = (foundLocation.code || '').toUpperCase()
            const targetFullCode = (foundLocation.fullCode || '').toUpperCase()
            return linkedList.includes(targetCode) || linkedList.includes(targetFullCode)
          })
        }
        setLinkedStockRoom(stockLoc || null)
      }

      // Try to find product info
      const categoryDesc = foundLocation.categoryDesc || foundLocation.categoryEn
      if (categoryDesc) {
        const prod = products.find(p =>
          (p.name || '').toLowerCase().includes(categoryDesc.toLowerCase()) ||
          (p.nameKh || '').includes(categoryDesc)
        )
        setProductInfo(prod || { name: categoryDesc, nameKh: foundLocation.categoryKm })
      }
    } else {
      // Try to find by product
      const foundProduct = products.find(p =>
        (p.code || '').toUpperCase().includes(needle) ||
        (p.barCode || '').toUpperCase() === needle ||
        (p.name || '').toUpperCase().includes(needle)
      )

      if (foundProduct) {
        setProductInfo(foundProduct)

        // Find store location with this product
        const storeLoc = locations.find(l =>
          (l.categoryDesc || '').toLowerCase().includes((foundProduct.name || '').toLowerCase()) &&
          l.area === 'STORE'
        )

        if (storeLoc) {
          setSelectedLocation(storeLoc)

          const stockRoomCode = (storeLoc.stockRoomLocation || storeLoc.linkedStockRoom || '').trim()
          let stockLoc = null
          if (stockRoomCode) {
            stockLoc = locations.find(l =>
              (l.code === stockRoomCode || l.fullCode === stockRoomCode) &&
              (l.area === 'STOCK_ROOM' || l.area === 'WAREHOUSE')
            )
          }
          if (!stockLoc) {
            stockLoc = locations.find(l => {
              if (l.area !== 'STOCK_ROOM' && l.area !== 'WAREHOUSE') return false
              const linkedList = toLocationArray(l.linkedStoreLocations || l.linkedStoreLocation).map(s => s.toUpperCase())
              const targetCode = (storeLoc.code || '').toUpperCase()
              const targetFullCode = (storeLoc.fullCode || '').toUpperCase()
              return linkedList.includes(targetCode) || linkedList.includes(targetFullCode)
            })
          }
          setLinkedStockRoom(stockLoc || null)
        }
      } else {
        alert(t('notFound', lang))
      }
    }
  }, [query, locations, products, lang])

  // Camera functions
  const startCamera = async () => {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })

      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.setAttribute('playsinline', 'true')
        videoRef.current.setAttribute('webkit-playsinline', 'true')
        videoRef.current.setAttribute('muted', 'true')
        videoRef.current.setAttribute('autoplay', 'true')
        videoRef.current.playsInline = true
        videoRef.current.muted = true
        videoRef.current.autoplay = true

        const playVideo = () => {
          videoRef.current?.play().catch((err) => {
            console.warn('Video play catch:', err)
          })
        }

        if (videoRef.current.readyState >= 1) {
          playVideo()
        } else {
          videoRef.current.addEventListener('loadedmetadata', playVideo, { once: true })
        }

        streamRef.current = stream
      }
      setShowCamera(true)
    } catch (err) {
      console.error('Camera error:', err)
      alert(t('enableCamera', lang))
    }
  }

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause()
        videoRef.current.srcObject = null
      } catch {
        // ignore
      }
    }
    setShowCamera(false)
  }

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current
      const canvas = canvasRef.current

      canvas.width = video.videoWidth
      canvas.height = video.videoHeight

      const ctx = canvas.getContext('2d')
      ctx.drawImage(video, 0, 0)

      const photoData = canvas.toDataURL('image/jpeg', 0.8)
      setCapturedPhoto(photoData)
      stopCamera()
    }
  }

  // Confirm refill
  const confirmRefill = async () => {
    if (!selectedLocation || !productInfo) {
      alert(isKh ? 'សូមជ្រើសរើសទីតាំង និងផលិតផលសិន!' : 'Please select location and product first!')
      return
    }

    const refillRecord = {
      id: `refill-${Date.now()}`,
      timestamp: new Date().toISOString(),
      storeLocation: selectedLocation.code,
      stockRoomLocation: linkedStockRoom?.code || 'N/A',
      product: productInfo.name || productInfo.code,
      productKh: productInfo.nameKh || '',
      quantity: refillQty,
      notes: refillNotes,
      photo: capturedPhoto,
      refillBy: localStorage.getItem('user') ? JSON.parse(localStorage.getItem('user')).username : 'Staff',
    }

    // Save to refill history
    const updatedHistory = [refillRecord, ...refillHistory]
    setRefillHistory(updatedHistory)
    localStorage.setItem('refill_history', JSON.stringify(updatedHistory))

    // Save to audit log
    try {
      const auditLog = {
        entityType: 'REFILL',
        actionType: 'REFILL_COMPLETED',
        entityId: refillRecord.id,
        description: `Refilled ${productInfo.name} at ${selectedLocation.code} from ${linkedStockRoom?.code || 'stock room'}`,
        metadata: JSON.stringify(refillRecord)
      }

      // Store in localStorage for audit feed
      const existingAudits = localStorage.getItem('audit_logs')
      const audits = existingAudits ? JSON.parse(existingAudits) : []
      audits.unshift(auditLog)
      localStorage.setItem('audit_logs', JSON.stringify(audits))
    } catch (err) {
      console.error('Error saving audit log:', err)
    }

    alert(t('refillSuccess', lang))

    // Reset form
    setQuery('')
    setSelectedLocation(null)
    setLinkedStockRoom(null)
    setProductInfo(null)
    setCapturedPhoto(null)
    setRefillQty(1)
    setRefillNotes('')
  }

  return (
    <div className={`refill-management ${isDark ? 'dark' : ''}`}>
      <div className="refill-header">
        <h1>{t('title', lang)}</h1>
        <p className="subtitle">{t('subtitle', lang)}</p>
      </div>

      {/* Search Section */}
      <div className="refill-search-section">
        <div className="search-input-group">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
            placeholder={t('searchProduct', lang)}
            className="search-input"
          />
          <button onClick={handleSearch} className="btn-search">
             {isKh ? 'ស្វែងរក' : 'Search'}
          </button>
          <button onClick={() => setQuery('')} className="btn-scan">
            📷 {t('scanBarcode', lang)}
          </button>
        </div>
      </div>

      {/* Location Info Cards */}
      {selectedLocation && (
        <div className="location-cards">
          <div className="location-card store-location">
            <div className="card-header" style={{ background: GREEN }}>
              <span className="card-icon">🏪</span>
              <h3>{t('storeLocation', lang)}</h3>
            </div>
            <div className="card-body">
              <div className="location-code">{selectedLocation.code}</div>
              <div className="location-details">
                <div className="detail-row">
                  <span className="label">{isKh ? 'តំបន់' : 'Zone'}:</span>
                  <span className="value">{selectedLocation.zone}</span>
                </div>
                <div className="detail-row">
                  <span className="label">{isKh ? 'ជួរដើរ' : 'Aisle'}:</span>
                  <span className="value">{selectedLocation.aisle}</span>
                </div>
                <div className="detail-row">
                  <span className="label">{isKh ? 'ប្លុក' : 'Bay'}:</span>
                  <span className="value">{selectedLocation.bay}</span>
                </div>
                <div className="detail-row">
                  <span className="label">{isKh ? 'ថ្នាក់' : 'Shelf'}:</span>
                  <span className="value">{selectedLocation.shelf}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="arrow-connector">
            <div className="arrow">→</div>
            <span className="arrow-label">{isKh ? 'ភ្ជាប់ទៅ' : 'Linked to'}</span>
          </div>

          <div className={`location-card stock-location ${!linkedStockRoom ? 'no-link' : ''}`}>
            <div className="card-header" style={{ background: linkedStockRoom ? ORANGE : '#999' }}>
              <span className="card-icon">📦</span>
              <h3>{t('stockRoomLocation', lang)}</h3>
            </div>
            <div className="card-body">
              {linkedStockRoom ? (
                <>
                  <div className="location-code">{linkedStockRoom.code}</div>
                  <div className="location-details">
                    <div className="detail-row">
                      <span className="label">{isKh ? 'តំបន់' : 'Zone'}:</span>
                      <span className="value">{linkedStockRoom.zone}</span>
                    </div>
                    <div className="detail-row">
                      <span className="label">{isKh ? 'ជួរ' : 'Round'}:</span>
                      <span className="value">{linkedStockRoom.aisle}</span>
                    </div>
                    <div className="detail-row">
                      <span className="label">{isKh ? 'ប្លុក' : 'Block'}:</span>
                      <span className="value">{linkedStockRoom.bay}</span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="no-link-message">
                  <span className="icon">⚠️</span>
                  <p>{t('noStockRoom', lang)}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Product Info */}
      {productInfo && (
        <div className="product-info-card">
          <h3>{t('productInfo', lang)}</h3>
          <div className="product-details">
            <div className="product-name">
              {productInfo.name || productInfo.nameEn}
              {productInfo.nameKh && <span className="name-kh"> • {productInfo.nameKh}</span>}
            </div>
            {productInfo.code && (
              <div className="product-code">Code: {productInfo.code}</div>
            )}
            {productInfo.barCode && (
              <div className="product-barcode">Barcode: {productInfo.barCode}</div>
            )}
          </div>
        </div>
      )}

      {/* Refill Action Section */}
      {selectedLocation && productInfo && (
        <div className="refill-action-section">
          <div className="photo-section">
            {!showCamera && !capturedPhoto && (
              <button onClick={startCamera} className="btn-camera">
                📸 {t('takePhoto', lang)}
              </button>
            )}

            {showCamera && (
              <div className="camera-container">
                <video ref={videoRef} autoPlay playsInline muted className="camera-video" />
                <canvas ref={canvasRef} style={{ display: 'none' }} />
                <div className="camera-controls">
                  <button onClick={capturePhoto} className="btn-capture">
                    📷 {isKh ? 'ថត' : 'Capture'}
                  </button>
                  <button onClick={stopCamera} className="btn-cancel">
                    {isKh ? 'បោះបង់' : 'Cancel'}
                  </button>
                </div>
              </div>
            )}

            {capturedPhoto && (
              <div className="photo-preview">
                <img src={capturedPhoto} alt="Captured" />
                <button onClick={() => setCapturedPhoto(null)} className="btn-retake">
                  🔄 {isKh ? 'ថតម្តងទៀត' : 'Retake'}
                </button>
              </div>
            )}
          </div>

          <div className="refill-form">
            <div className="form-group">
              <label>{t('qty', lang)}</label>
              <input
                type="number"
                value={refillQty}
                onChange={(e) => setRefillQty(parseInt(e.target.value) || 1)}
                min="1"
                className="qty-input"
              />
            </div>

            <div className="form-group">
              <label>{t('notes', lang)}</label>
              <textarea
                value={refillNotes}
                onChange={(e) => setRefillNotes(e.target.value)}
                placeholder={isKh ? 'កំណត់ចំណាំបន្ថែម...' : 'Additional notes...'}
                className="notes-textarea"
                rows="3"
              />
            </div>

            <button onClick={confirmRefill} className="btn-confirm-refill">
              ✓ {t('confirmRefill', lang)}
            </button>
          </div>
        </div>
      )}

      {/* Refill History */}
      <div className="refill-history-section">
        <h3>{t('refillHistory', lang)}</h3>
        {refillHistory.length === 0 ? (
          <p className="empty-message">{isKh ? 'មិនទាន់មានប្រវត្តិ' : 'No refill history yet'}</p>
        ) : (
          <div className="history-list">
            {refillHistory.slice(0, 10).map((record) => (
              <div key={record.id} className="history-item">
                {record.photo && (
                  <div className="history-photo">
                    <img src={record.photo} alt="Refill" />
                  </div>
                )}
                <div className="history-details">
                  <div className="history-product">{record.product}</div>
                  <div className="history-locations">
                    <span className="store-loc">🏪 {record.storeLocation}</span>
                    <span className="arrow">→</span>
                    <span className="stock-loc">📦 {record.stockRoomLocation}</span>
                  </div>
                  <div className="history-meta">
                    <span className="qty">Qty: {record.quantity}</span>
                    <span className="time">{new Date(record.timestamp).toLocaleString()}</span>
                    <span className="user">{record.refillBy}</span>
                  </div>
                  {record.notes && (
                    <div className="history-notes">💬 {record.notes}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default RefillManagement
