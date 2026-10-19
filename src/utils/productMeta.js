// Storage key for local extended product metadata (scale, plu, attributes, packaging, types, etc.)
const STORAGE_KEY = 'bg_products_extended_meta_v1'

export const getStoredProductMetaMap = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

export const saveProductExtendedMeta = (idOrCode, meta) => {
  if (!idOrCode) return
  try {
    const map = getStoredProductMetaMap()
    const key = String(idOrCode)
    map[key] = {
      ...(map[key] || {}),
      ...meta,
      updatedAt: new Date().toISOString(),
    }
    // Also store by code, sku, barcode if present
    if (meta.code) {
      map[`code_${String(meta.code).trim().toLowerCase()}`] = map[key]
      map[String(meta.code).trim()] = map[key]
    }
    if (meta.sku) {
      map[`sku_${String(meta.sku).trim().toLowerCase()}`] = map[key]
      map[String(meta.sku).trim()] = map[key]
    }
    if (meta.barcode || meta.barCode) {
      const b = String(meta.barcode || meta.barCode).trim()
      map[`barcode_${b.toLowerCase()}`] = map[key]
      map[b] = map[key]
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {}
}

const enrichWithMetadata = (product, map) => {
  if (!product) return product
  const idKey = product.id ? String(product.id) : null
  const codeKey = product.code ? `code_${String(product.code).trim().toLowerCase()}` : null

  const savedMeta = (idKey && map[idKey]) || (codeKey && map[codeKey]) || {}

  const hasScale = Boolean(
    product.scale ||
    product.isScale ||
    product.hasScale ||
    savedMeta.scale ||
    savedMeta.isScale ||
    savedMeta.hasScale
  )

  const isSerialize = Boolean(
    product.serialize !== undefined
      ? product.serialize
      : (product.serial !== undefined ? product.serial : savedMeta.serialize)
  )

  const isExpired = Boolean(
    product.expired !== undefined
      ? product.expired
      : (product.expiryDate !== undefined ? product.expiryDate : savedMeta.expired)
  )

  return {
    ...savedMeta,
    ...product,
    scale: hasScale,
    isScale: hasScale,
    hasScale: hasScale,
    serialize: isSerialize,
    expired: isExpired,
    allowDiscount: product.allowDiscount !== undefined ? Boolean(product.allowDiscount) : (savedMeta.allowDiscount !== undefined ? Boolean(savedMeta.allowDiscount) : true),
    noneWeight: Boolean(product.noneWeight ?? savedMeta.noneWeight),
    productType: product.productType || savedMeta.productType || 'Stock',
    plu: product.plu || product.pluCode || savedMeta.plu || savedMeta.pluCode || '',
    packDate: product.packDate || savedMeta.packDate || '',
    expireDays: product.expireDays || savedMeta.expireDays || '',
    scaleUom: product.scaleUom || savedMeta.scaleUom || product.uom || '',
    expiredNumber: product.expiredNumber || savedMeta.expiredNumber || '30',
    expiredType: product.expiredType || savedMeta.expiredType || 'Day',
    reorderPoint: product.reorderPoint ?? savedMeta.reorderPoint ?? '',
    maxOverPo: product.maxOverPo ?? savedMeta.maxOverPo ?? '',
    orderQty: product.orderQty ?? savedMeta.orderQty ?? '',
    tags: product.tags || savedMeta.tags || '',
    uomRows: Array.isArray(product.uomRows) && product.uomRows.length > 0 ? product.uomRows : (savedMeta.uomRows || null),
    variantRows: Array.isArray(product.variantRows) && product.variantRows.length > 0 ? product.variantRows : (savedMeta.variantRows || null),
    attributes: Array.isArray(product.attributes) && product.attributes.length > 0 ? product.attributes : (savedMeta.attributes || null),
    fixedPkgRows: Array.isArray(product.fixedPkgRows) && product.fixedPkgRows.length > 0 ? product.fixedPkgRows : (savedMeta.fixedPkgRows || null),
    flexiblePkgRows: Array.isArray(product.flexiblePkgRows) && product.flexiblePkgRows.length > 0 ? product.flexiblePkgRows : (savedMeta.flexiblePkgRows || null),
    image: product.image || product.imageUrl || savedMeta.image || savedMeta.imageUrl || null,
    imageUrl: product.imageUrl || product.image || savedMeta.imageUrl || savedMeta.image || null,
    requiredQty: product.requiredQty ?? savedMeta.requiredQty ?? '1',
  }
}

export const getProductImage = (product, map = null) => {
  if (!product) return null
  const direct = product.imageUrl || product.image || (Array.isArray(product.images) ? product.images[0] : null) || product.photo
  if (direct && typeof direct === 'string' && direct.trim() && !direct.startsWith('blob:')) {
    return direct.trim()
  }
  const meta = map || getStoredProductMetaMap()
  const idKey = product.id ? String(product.id) : null
  const skuKey = product.sku ? String(product.sku).trim() : null
  const codeKey = product.code ? String(product.code).trim() : null
  const barKey = (product.barcode || product.barCode) ? String(product.barcode || product.barCode).trim() : null

  const candidate =
    (idKey && meta[idKey]) ||
    (skuKey && (meta[skuKey] || meta[`code_${skuKey.toLowerCase()}`] || meta[`sku_${skuKey.toLowerCase()}`])) ||
    (codeKey && (meta[codeKey] || meta[`code_${codeKey.toLowerCase()}`])) ||
    (barKey && (meta[barKey] || meta[`barcode_${barKey.toLowerCase()}`])) ||
    null

  if (candidate) {
    const metaImg = candidate.imageUrl || candidate.image || (Array.isArray(candidate.images) ? candidate.images[0] : null) || candidate.photo
    if (metaImg && typeof metaImg === 'string' && metaImg.trim() && !metaImg.startsWith('blob:')) {
      return metaImg.trim()
    }
  }

  // Fallback: check bgs-stock-products from localStorage
  try {
    if (typeof localStorage !== 'undefined') {
      const rawStock = localStorage.getItem('bgs-stock-products')
      if (rawStock) {
        const stockList = JSON.parse(rawStock)
        if (Array.isArray(stockList)) {
          const match = stockList.find((sp) =>
            (idKey && String(sp.id) === idKey) ||
            (skuKey && (String(sp.sku || sp.code || '').trim().toUpperCase() === skuKey.toUpperCase())) ||
            (codeKey && (String(sp.code || sp.sku || '').trim().toUpperCase() === codeKey.toUpperCase())) ||
            (barKey && (String(sp.barcode || sp.barCode || '').trim().toUpperCase() === barKey.toUpperCase()))
          )
          if (match) {
            const mImg = match.imageUrl || match.image || (Array.isArray(match.images) ? match.images[0] : null)
            if (mImg && typeof mImg === 'string' && mImg.trim() && !mImg.startsWith('blob:')) {
              return mImg.trim()
            }
          }
        }
      }
    }
  } catch {}

  return null
}

export const enrichProductWithMeta = (product) => enrichWithMetadata(product, getStoredProductMetaMap())

export const enrichProductList = (list) => {
  if (!Array.isArray(list)) return []
  const map = getStoredProductMetaMap()
  return list.map((product) => enrichWithMetadata(product, map))
}
