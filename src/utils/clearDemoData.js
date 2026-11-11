import { requestDeleteConfirmation } from './confirmDelete';
/**
 * Clear All Demo Data Utility
 * Removes all products, location codes, categories, brands, units, and other demo data
 * from both backend database and localStorage
 */

import {
  adminProductAPI,
  adminCategoryAPI,
  adminProductGroupAPI,
  adminBrandAPI,
  adminUnitAPI,
  adminLocationCodeAPI,
  adminSupplierAPI,
  adminCustomerAPI,
  adminProductScaleAPI,
  adminReceiveDocAPI,
  adminIssueDocAPI,
  adminAdjustmentDocAPI,
  adminSerialNumberAPI,
} from '../api/api'

const STOCK_PREFIX = 'bgs-stock-'

/**
 * Clear all localStorage items related to stock management
 */
function clearLocalStorage() {
  const keysToRemove = [
    // Stock collections
    `${STOCK_PREFIX}products`,
    `${STOCK_PREFIX}categories`,
    `${STOCK_PREFIX}product-groups`,
    `${STOCK_PREFIX}brands`,
    `${STOCK_PREFIX}units`,
    `${STOCK_PREFIX}location-codes`,
    `${STOCK_PREFIX}suppliers`,
    `${STOCK_PREFIX}customers`,
    `${STOCK_PREFIX}scales`,
    `${STOCK_PREFIX}serials`,

    // Planogram database
    'store_mapping_db',
    'store-mapping-db-v2',

    // Other stock-related data
    'stock_categories_updated',
    'stock_locations_updated',
  ]

  keysToRemove.forEach(key => {
    try {
      localStorage.removeItem(key)
      console.log(`✓ Removed localStorage key: ${key}`)
    } catch (err) {
      console.warn(`Failed to remove ${key}:`, err)
    }
  })

  // Also clear any items that start with STOCK_PREFIX
  const allKeys = Object.keys(localStorage)
  allKeys.forEach(key => {
    if (key.startsWith(STOCK_PREFIX)) {
      try {
        localStorage.removeItem(key)
        console.log(`✓ Removed localStorage key: ${key}`)
      } catch (err) {
        console.warn(`Failed to remove ${key}:`, err)
      }
    }
  })
}

/**
 * Clear all products from backend
 */
async function clearProducts() {
  try {
    const res = await adminProductAPI.getAll()
    const products = res?.data || []

    console.log(`Found ${products.length} products to delete...`)

    let deleted = 0
    for (const product of products) {
      try {
        await adminProductAPI.delete(product.id)
        deleted++
      } catch (err) {
        console.warn(`Failed to delete product ${product.id}:`, err.message)
      }
    }

    console.log(`✓ Deleted ${deleted}/${products.length} products`)
    return { total: products.length, deleted }
  } catch (err) {
    console.error('Error clearing products:', err.message)
    return { total: 0, deleted: 0, error: err.message }
  }
}

/**
 * Clear all categories from backend
 */
async function clearCategories() {
  try {
    const res = await adminCategoryAPI.getAll()
    const categories = res?.data || []

    console.log(`Found ${categories.length} categories to delete...`)

    let deleted = 0
    for (const cat of categories) {
      try {
        await adminCategoryAPI.delete(cat.id)
        deleted++
      } catch (err) {
        console.warn(`Failed to delete category ${cat.id}:`, err.message)
      }
    }

    console.log(`✓ Deleted ${deleted}/${categories.length} categories`)
    return { total: categories.length, deleted }
  } catch (err) {
    console.error('Error clearing categories:', err.message)
    return { total: 0, deleted: 0, error: err.message }
  }
}

/**
 * Clear all product groups from backend
 */
async function clearProductGroups() {
  try {
    const res = await adminProductGroupAPI.getAll()
    const groups = res?.data || []

    console.log(`Found ${groups.length} product groups to delete...`)

    let deleted = 0
    for (const group of groups) {
      try {
        await adminProductGroupAPI.delete(group.id)
        deleted++
      } catch (err) {
        console.warn(`Failed to delete group ${group.id}:`, err.message)
      }
    }

    console.log(`✓ Deleted ${deleted}/${groups.length} product groups`)
    return { total: groups.length, deleted }
  } catch (err) {
    console.error('Error clearing product groups:', err.message)
    return { total: 0, deleted: 0, error: err.message }
  }
}

/**
 * Clear all brands from backend
 */
async function clearBrands() {
  try {
    const res = await adminBrandAPI.getAll()
    const brands = res?.data || []

    console.log(`Found ${brands.length} brands to delete...`)

    let deleted = 0
    for (const brand of brands) {
      try {
        await adminBrandAPI.delete(brand.id)
        deleted++
      } catch (err) {
        console.warn(`Failed to delete brand ${brand.id}:`, err.message)
      }
    }

    console.log(`✓ Deleted ${deleted}/${brands.length} brands`)
    return { total: brands.length, deleted }
  } catch (err) {
    console.error('Error clearing brands:', err.message)
    return { total: 0, deleted: 0, error: err.message }
  }
}

/**
 * Clear all location codes from backend
 */
async function clearLocationCodes() {
  try {
    const res = await adminLocationCodeAPI.getAll()
    const locations = res?.data || []

    console.log(`Found ${locations.length} location codes to delete...`)

    let deleted = 0
    for (const loc of locations) {
      try {
        await adminLocationCodeAPI.delete(loc.id || loc.code)
        deleted++
      } catch (err) {
        console.warn(`Failed to delete location ${loc.code}:`, err.message)
      }
    }

    console.log(`✓ Deleted ${deleted}/${locations.length} location codes`)
    return { total: locations.length, deleted }
  } catch (err) {
    console.error('Error clearing location codes:', err.message)
    return { total: 0, deleted: 0, error: err.message }
  }
}

/**
 * Clear all product scales from backend
 */
async function clearProductScales() {
  try {
    const res = await adminProductScaleAPI.getAll()
    const scales = res?.data || []

    console.log(`Found ${scales.length} product scales to delete...`)

    let deleted = 0
    for (const scale of scales) {
      try {
        await adminProductScaleAPI.delete(scale.id)
        deleted++
      } catch (err) {
        console.warn(`Failed to delete scale ${scale.id}:`, err.message)
      }
    }

    console.log(`✓ Deleted ${deleted}/${scales.length} product scales`)
    return { total: scales.length, deleted }
  } catch (err) {
    console.error('Error clearing product scales:', err.message)
    return { total: 0, deleted: 0, error: err.message }
  }
}

/**
 * Clear all stock documents (receive, issue, adjustment)
 */
async function clearStockDocuments() {
  try {
    let totalDeleted = 0
    let totalCount = 0

    // Clear receive documents
    try {
      const receiveRes = await adminReceiveDocAPI.getAll()
      const receiveDocs = receiveRes?.data || []
      totalCount += receiveDocs.length

      for (const doc of receiveDocs) {
        try {
          await adminReceiveDocAPI.delete(doc.id)
          totalDeleted++
        } catch (err) {
          console.warn(`Failed to delete receive doc ${doc.id}:`, err.message)
        }
      }
    } catch (err) {
      console.warn('Error clearing receive documents:', err.message)
    }

    // Clear issue documents
    try {
      const issueRes = await adminIssueDocAPI.getAll()
      const issueDocs = issueRes?.data || []
      totalCount += issueDocs.length

      for (const doc of issueDocs) {
        try {
          await adminIssueDocAPI.delete(doc.id)
          totalDeleted++
        } catch (err) {
          console.warn(`Failed to delete issue doc ${doc.id}:`, err.message)
        }
      }
    } catch (err) {
      console.warn('Error clearing issue documents:', err.message)
    }

    // Clear adjustment documents
    try {
      const adjustRes = await adminAdjustmentDocAPI.getAll()
      const adjustDocs = adjustRes?.data || []
      totalCount += adjustDocs.length

      for (const doc of adjustDocs) {
        try {
          await adminAdjustmentDocAPI.delete(doc.id)
          totalDeleted++
        } catch (err) {
          console.warn(`Failed to delete adjustment doc ${doc.id}:`, err.message)
        }
      }
    } catch (err) {
      console.warn('Error clearing adjustment documents:', err.message)
    }

    console.log(`✓ Deleted ${totalDeleted}/${totalCount} stock documents`)
    return { total: totalCount, deleted: totalDeleted }
  } catch (err) {
    console.error('Error clearing stock documents:', err.message)
    return { total: 0, deleted: 0, error: err.message }
  }
}

/**
 * Clear all serial numbers from backend
 */
async function clearSerialNumbers() {
  try {
    const res = await adminSerialNumberAPI.getAll()
    const serials = res?.data || []

    console.log(`Found ${serials.length} serial numbers to delete...`)

    let deleted = 0
    for (const serial of serials) {
      try {
        await adminSerialNumberAPI.delete(serial.id)
        deleted++
      } catch (err) {
        console.warn(`Failed to delete serial ${serial.id}:`, err.message)
      }
    }

    console.log(`✓ Deleted ${deleted}/${serials.length} serial numbers`)
    return { total: serials.length, deleted }
  } catch (err) {
    console.error('Error clearing serial numbers:', err.message)
    return { total: 0, deleted: 0, error: err.message }
  }
}

/**
 * Main function to clear all demo data
 */
export async function clearAllDemoData(options = {}) {
  const {
    clearProducts: shouldClearProducts = true,
    clearCategories: shouldClearCategories = true,
    clearGroups: shouldClearGroups = true,
    clearBrands: shouldClearBrands = true,
    clearLocations: shouldClearLocations = true,
    clearScales: shouldClearScales = true,
    clearDocuments: shouldClearDocuments = true,
    clearSerials: shouldClearSerials = true,
    clearLocalStorageData = true,
  } = options

  console.log('🧹 Starting demo data cleanup...')
  console.log('⚠️  This operation cannot be undone!')

  const results = {
    products: { total: 0, deleted: 0 },
    categories: { total: 0, deleted: 0 },
    groups: { total: 0, deleted: 0 },
    brands: { total: 0, deleted: 0 },
    locations: { total: 0, deleted: 0 },
    scales: { total: 0, deleted: 0 },
    documents: { total: 0, deleted: 0 },
    serials: { total: 0, deleted: 0 },
    localStorage: false,
  }

  try {
    // Clear in order to avoid foreign key constraints

    // 1. Clear stock documents first (they reference products)
    if (shouldClearDocuments) {
      console.log('\n📦 Clearing stock documents...')
      results.documents = await clearStockDocuments()
    }

    // 2. Clear serial numbers (they reference products)
    if (shouldClearSerials) {
      console.log('\n🔢 Clearing serial numbers...')
      results.serials = await clearSerialNumbers()
    }

    // 3. Clear product scales (they reference products)
    if (shouldClearScales) {
      console.log('\n⚖️  Clearing product scales...')
      results.scales = await clearProductScales()
    }

    // 4. Clear products
    if (shouldClearProducts) {
      console.log('\n📦 Clearing products...')
      results.products = await clearProducts()
    }

    // 5. Clear location codes
    if (shouldClearLocations) {
      console.log('\n📍 Clearing location codes...')
      results.locations = await clearLocationCodes()
    }

    // 6. Clear categories
    if (shouldClearCategories) {
      console.log('\n🏷️  Clearing categories...')
      results.categories = await clearCategories()
    }

    // 7. Clear product groups
    if (shouldClearGroups) {
      console.log('\n📁 Clearing product groups...')
      results.groups = await clearProductGroups()
    }

    // 8. Clear brands
    if (shouldClearBrands) {
      console.log('\n👑 Clearing brands...')
      results.brands = await clearBrands()
    }

    // 9. Clear localStorage
    if (clearLocalStorageData) {
      console.log('\n💾 Clearing localStorage...')
      clearLocalStorage()
      results.localStorage = true
    }

    console.log('\n✅ Demo data cleanup completed!')
    console.log('\n📊 Summary:')
    console.log(`   Products: ${results.products.deleted}/${results.products.total} deleted`)
    console.log(`   Categories: ${results.categories.deleted}/${results.categories.total} deleted`)
    console.log(`   Product Groups: ${results.groups.deleted}/${results.groups.total} deleted`)
    console.log(`   Brands: ${results.brands.deleted}/${results.brands.total} deleted`)
    console.log(`   Location Codes: ${results.locations.deleted}/${results.locations.total} deleted`)
    console.log(`   Product Scales: ${results.scales.deleted}/${results.scales.total} deleted`)
    console.log(`   Stock Documents: ${results.documents.deleted}/${results.documents.total} deleted`)
    console.log(`   Serial Numbers: ${results.serials.deleted}/${results.serials.total} deleted`)
    console.log(`   LocalStorage: ${results.localStorage ? 'Cleared' : 'Skipped'}`)

    // Trigger events to refresh UI
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('stock_data_cleared'))
      window.dispatchEvent(new Event('storage'))
      window.dispatchEvent(new CustomEvent('stock_categories_updated', { detail: [] }))
      window.dispatchEvent(new CustomEvent('stock_locations_updated', { detail: [] }))
    }

    return {
      success: true,
      results,
      message: 'All demo data has been cleared successfully',
    }
  } catch (err) {
    console.error('❌ Error during cleanup:', err)
    return {
      success: false,
      results,
      error: err.message,
      message: 'Demo data cleanup completed with errors',
    }
  }
}

/**
 * Quick function to clear everything
 */
export async function clearEverything() {
  const confirmed = (await requestDeleteConfirmation('⚠️ WARNING: This will delete ALL data including:\n\n' +
    '• All Products\n' +
    '• All Categories\n' +
    '• All Product Groups\n' +
    '• All Brands\n' +
    '• All Location Codes\n' +
    '• All Product Scales\n' +
    '• All Stock Documents\n' +
    '• All Serial Numbers\n' +
    '• All LocalStorage Data\n\n' +
    'This action CANNOT be undone!\n\n' +
    'Are you sure you want to continue?'))

  if (!confirmed) {
    console.log('❌ Data clearing cancelled by user')
    return { success: false, message: 'Operation cancelled by user' }
  }

  return await clearAllDemoData()
}

export default {
  clearAllDemoData,
  clearEverything,
  clearProducts,
  clearCategories,
  clearProductGroups,
  clearBrands,
  clearLocationCodes,
  clearProductScales,
  clearStockDocuments,
  clearSerialNumbers,
  clearLocalStorage,
}
