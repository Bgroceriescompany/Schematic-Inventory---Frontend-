/**
 * Role Privileges Catalogue for Store Location Mapping & Refill System
 * 
 * Configured across the 8 primary application modules:
 * 1. Dashboard (dashboard)
 * 2. Location (location)
 * 3. Stock (stock)
 * 4. Audit (audit)
 * 5. Feed (feed)
 * 6. Mapping (mapping)
 * 7. QR Labels (labels)
 * 8. Users (users)
 * 
 * Supports 3 Permission Access Levels:
 * - NO_ACCESS: No Read / Hidden / No permission
 * - READ: View Only / Read-only inspection
 * - MODIFY: Full control / Create / Edit / Delete / Execute
 */

import { TRANSFER_ROUTES } from '../utils/stockLocationAccess';

export const PERMISSION_LEVELS = {
  NO_ACCESS: 'NO_ACCESS', // No Read
  READ: 'READ',           // View Only
  MODIFY: 'MODIFY',       // Modify / Full Access
};

export const PERMISSION_OPTIONS = [
  {
    value: PERMISSION_LEVELS.NO_ACCESS,
    label: 'No Read',
    khLabel: 'គ្មានសិទ្ធិមើល',
    icon: '🚫',
    color: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.1)',
    border: 'rgba(239, 68, 68, 0.25)',
    description: 'No access. Module and feature are completely hidden.',
  },
  {
    value: PERMISSION_LEVELS.READ,
    label: 'View Only',
    khLabel: 'មើលតែប៉ុណ្ណោះ',
    icon: '👁️',
    color: '#0284c7',
    bg: 'rgba(2, 132, 199, 0.1)',
    border: 'rgba(2, 132, 199, 0.25)',
    description: 'Can browse, inspect and search. Cannot create, edit or delete.',
  },
  {
    value: PERMISSION_LEVELS.MODIFY,
    label: 'Modify',
    khLabel: 'កែសម្រួលបាន',
    icon: '✏️',
    color: '#059669',
    bg: 'rgba(5, 150, 105, 0.1)',
    border: 'rgba(5, 150, 105, 0.25)',
    description: 'Full permission: create, edit, delete, adjust and execute.',
  },
];

/**
 * The 8 Core Business Modules of the Store Location Mapping & Refill System
 */
export const STORE_MODULES = [
  // ==========================================
  // 1. Dashboard
  // ==========================================
  {
    id: 'dashboard',
    name: 'Dashboard',
    khName: 'ផ្ទាំងគ្រប់គ្រងទូទៅ',
    icon: '📊',
    description: 'High-level store KPIs, occupancy analytics, inventory health and live activity widgets',
    features: [
      {
        id: 'dashboard_overview',
        name: 'KPI & Store Overview',
        khName: 'ទិដ្ឋភាពទូទៅនៃផ្ទាំងគ្រប់គ្រង & សូចនាករ',
        icon: '📈',
        description: 'View total products, locations, shelf occupancy rate, and high-level retail metrics.',
      },
      {
        id: 'dashboard_stock_status',
        name: 'Stock Status & Low Inventory Alerts',
        khName: 'ស្ថានភាពស្តុក & ការជូនដំណឹងទំនិញជិតអស់',
        icon: '⚠️',
        description: 'Monitor out-of-stock items, urgent refills, and critical threshold warnings.',
      },
      {
        id: 'dashboard_quick_refill',
        name: 'Quick Refill Action',
        khName: 'ការបំពេញស្តុកបន្ទាន់ពីផ្ទាំងគ្រប់គ្រង',
        icon: '⚡',
        description: 'Initiate and submit instant floor replenishment requests directly from dashboard cards.',
      },
      {
        id: 'dashboard_feed_widget',
        name: 'Live Internal Audit Feed Widget',
        khName: 'ផ្ទាំងសកម្មភាពផ្ទៃក្នុងទាន់ហេតុការណ៍',
        icon: '📢',
        description: 'View real-time feed updates, stock adjustments, and staff activities on dashboard.',
      },
      {
        id: 'dashboard_store_analytics',
        name: 'Category Breakdown & Heatmap',
        khName: 'ការវិភាគតាមប្រភេទមុខទំនិញ & ផែនទីហាង',
        icon: '🗺️',
        description: 'Inspect visual aisle category allocations and floor space mapping percentages.',
      },
    ],
  },

  // ==========================================
  // 2. Location
  // ==========================================
  {
    id: 'location',
    name: 'Location',
    aliases: ['locations', 'location-products'],
    khName: 'ទីតាំង & ធ្នើរហាង',
    icon: '📍',
    description: 'Store floor layout, rounds, bays, shelves, position codes and location hierarchy',
    features: [
      {
        id: 'location_view',
        name: 'View Locations & Hierarchy',
        khName: 'មើលទីតាំង & ថ្នាក់ធ្នើរហាង',
        icon: '',
        description: 'Browse store zones, tables, floors, blocks, and shelf coordinate codes.',
      },
      {
        id: 'location_create',
        name: 'Add Location / Zone / Shelf',
        khName: 'បង្កើតទីតាំង / តំបន់ / ធ្នើរថ្មី',
        icon: '➕',
        description: 'Create new retail areas, zones, gondola bays, and shelf blocks.',
      },
      {
        id: 'location_edit',
        name: 'Edit Location Details & Rename',
        khName: 'កែសម្រួលព័ត៌មានទីតាំង & ប្តូរឈ្មោះ',
        icon: '✏️',
        description: 'Modify English & Khmer names, shelf dimensions, capacities, and metadata.',
      },
      {
        id: 'location_delete',
        name: 'Delete / Archive Location',
        khName: 'លុប ឬផ្អាកទីតាំង និងធ្នើរ',
        icon: '🗑️',
        description: 'Remove empty shelves, bays, blocks, and unassigned floor zones.',
      },
      {
        id: 'location_products',
        name: 'Location Products Inspection',
        khName: 'ពិនិត្យទំនិញលើធ្នើរជាក់លាក់',
        icon: '📦',
        description: 'View all products currently assigned to a specific shelf location.',
      },
      {
        id: 'location_import_export',
        name: 'Import / Export Planogram & Excel',
        khName: 'នាំចូល / នាំចេញប្លង់ធ្នើរ និងឯកសារ Excel',
        icon: '📊',
        description: 'Upload Excel planogram spreadsheets or export shelf structure catalogs.',
      },
    ],
  },

  // ==========================================
  // 3. Stock
  // ==========================================
  {
    id: 'stock',
    name: 'Stock',
    aliases: ['stocks', 'products', 'inventory'],
    khName: 'ស្តុកទំនិញ',
    icon: '📦',
    description: 'Comprehensive inventory management, catalog master data, stock levels and adjustments',
    features: [
      {
        id: 'stock_catalog_view',
        name: 'Product Catalog & Inventory List',
        khName: 'កាតាឡុកទំនិញ & បញ្ជីស្តុកសរុប',
        icon: '📋',
        description: 'Browse all retail products, SKUs, barcodes, pricing, and quantities.',
      },
      {
        id: 'stock_product_add',
        name: 'Add New Product',
        khName: 'បន្ថែមទំនិញថ្មីចូលកាតាឡុក',
        icon: '➕',
        description: 'Register new products with SKU, title, category, brand, and pricing.',
      },
      {
        id: 'stock_product_edit',
        name: 'Edit Product Details',
        khName: 'កែសម្រួលព័ត៌មានទំនិញ',
        icon: '✏️',
        description: 'Update product title, barcodes, retail price, cost price, and images.',
      },
      {
        id: 'stock_product_delete',
        name: 'Delete / Deactivate Product',
        khName: 'លុប ឬផ្អាកទំនិញពីប្រព័ន្ធ',
        icon: '🗑️',
        description: 'Remove discontinued products from the active catalog directory.',
      },
      {
        id: 'stock_quantities',
        name: 'Product Quantities & Balances',
        khName: 'បរិមាណទំនិញក្នុងស្តុក & សមតុល្យ',
        icon: '🔢',
        description: 'Inspect on-hand, floor shelf stock, warehouse reserve and reorder points.',
      },
      {
        id: 'stock_adjustment',
        name: 'Stock Adjustment & Transactions',
        khName: 'កែសម្រួលស្តុកទំនិញ ចូល/ចេញ',
        icon: '🔄',
        description: 'Execute physical count adjustments, shrinkage write-offs, and stock transfers.',
      },
      {
        id: 'stock_product_groups',
        name: 'Product Groups',
        khName: 'ក្រុមផលិតផល',
        icon: '🗂️',
        description: 'Organize and manage retail product grouping taxonomies.',
      },
      {
        id: 'stock_categories',
        name: 'Product Categories',
        khName: 'ប្រភេទមុខទំនិញ (Categories)',
        icon: '🏷️',
        description: 'Manage departmental merchandise categories and aisle associations.',
      },
      {
        id: 'stock_brands',
        name: 'Brands Management',
        khName: 'គ្រប់គ្រងម៉ាកទំនិញ (Brands)',
        icon: '⭐',
        description: 'Maintain the directory of suppliers and brand manufacturers.',
      },
      {
        id: 'stock_uom',
        name: 'Units of Measure (UOM)',
        khName: 'ខ្នាតរង្វាស់ទំនិញ (UOM)',
        icon: '⚖️',
        description: 'Manage pieces, packs, cartons, boxes, bottles, and conversion factors.',
      },
      {
        id: 'stock_serial_info',
        name: 'Serial & Batch Information',
        khName: 'ព័ត៌មានលេខសម្គាល់ & បាច់ទំនិញ',
        icon: '🔢',
        description: 'Track individual serial numbers, batch codes, and warranty timelines.',
      },
      {
        id: 'stock_scale',
        name: 'Product Scale & Weighing',
        khName: 'ជញ្ជីងថ្លឹងទំនិញ & ទម្ងន់',
        icon: '⚖️',
        description: 'Configure weighted item PLUs, tare weights, and barcode scales.',
      },
      ...TRANSFER_ROUTES.map(route => ({
        id: route.id, name: `Transfer — ${route.name}`, khName: `Transfer — ${route.name}`, icon: '⇄',
        description: 'Modify allows this transfer route. View Only and No Read block transfers, including for administrators.',
      })),
      ...[['receiving', 'Receive Stage'], ['store', 'Main Store'], ['stock_room', 'Stock Room'], ['warehouse', 'Warehouse']].map(([area, name]) => ({
        id: `stock_deduct_${area}`, name: `Deduct — ${name}`, khName: `Deduct — ${name}`, icon: '📤',
        description: `Allow deductions at ${name}. Modify is required; server role location limits still apply.`,
      })),
      {
        id: 'stock_refill_mgmt',
        name: 'Refill & Replenishment Hub',
        khName: 'ការគ្រប់គ្រងការបំពេញទំនិញលើធ្នើរ',
        icon: '🚚',
        description: 'Coordinate stockroom-to-shelf refill requests and fulfillment verification.',
      },
    ],
  },

  // ==========================================
  // 4. Audit
  // ==========================================
  {
    id: 'audit',
    name: 'Audit',
    aliases: ['audits', 'audit_report'],
    khName: 'សវនកម្ម & របាយការណ៍',
    icon: '📋',
    description: 'Stock reconciliation, discrepancy flagging, resolution workflows and audit logs',
    features: [
      {
        id: 'audit_reports_view',
        name: 'View Audit Reports & History',
        khName: 'មើលរបាយការណ៍សវនកម្ម & ប្រវត្តិ',
        icon: '📄',
        description: 'Examine detailed audit logs, stock counts, and variance reports.',
      },
      {
        id: 'audit_discrepancy_log',
        name: 'Log Discrepancies & Audit Checks',
        khName: 'កត់ត្រាសវនកម្ម & ភាពមិនស៊ីគ្នា',
        icon: '⚠️',
        description: 'Flag damaged goods, missing items, or count mismatches during inspections.',
      },
      {
        id: 'audit_discrepancy_resolve',
        name: 'Resolve & Verify Discrepancies',
        khName: 'ដោះស្រាយ & អនុម័តភាពមិនស៊ីគ្នា',
        icon: '✅',
        description: 'Approve variance adjustments and mark discrepancy tickets as resolved.',
      },
      {
        id: 'audit_expiry_check',
        name: 'Expiry Date Checks & FIFO',
        khName: 'ពិនិត្យកាលបរិច្ឆេទផុតកំណត់ & FIFO',
        icon: '📅',
        description: 'Perform expiry audits and rotate perishable merchandise on shelves.',
      },
      {
        id: 'audit_export',
        name: 'Export Audit Data to Excel',
        khName: 'នាំចេញទិន្នន័យសវនកម្មជា Excel',
        icon: '📥',
        description: 'Download comprehensive audit histories and discrepancy reports in XLSX.',
      },
      {
        id: 'audit_reset',
        name: 'Reset / Purge Audit Logs',
        khName: 'សម្អាតប្រវត្តិសវនកម្មចាស់ៗ',
        icon: '🔄',
        description: 'Administrative action to reset test audit logs or archival batches.',
      },
    ],
  },

  // ==========================================
  // 5. Feed
  // ==========================================
  {
    id: 'feed',
    name: 'Feed',
    aliases: ['audit_feed', 'social_feed', 'activity_feed'],
    khName: 'សកម្មភាពផ្ទៃក្នុងទាន់ហេតុការណ៍',
    icon: '📢',
    description: 'Internal live activity wall, shelf facing proof photos, comments and staff reactions',
    features: [
      {
        id: 'feed_view',
        name: 'View Internal Activity Feed',
        khName: 'មើលសកម្មភាពសង្គមផ្ទៃក្នុង',
        icon: '👁️',
        description: 'Browse live chronological feed cards, photos, refills, and team notes.',
      },
      {
        id: 'feed_create_post',
        name: 'Publish Feed Activity & Photos',
        khName: 'បង្ហោះសកម្មភាពថ្មី & រូបភាពភស្តុតាង',
        icon: '📷',
        description: 'Post store updates, shelf facing pictures, and replenishment notices.',
      },
      {
        id: 'feed_interactions',
        name: 'Like & Comment on Feed Posts',
        khName: 'ចូលចិត្ត & បញ្ចេញមតិលើការបង្ហោះ',
        icon: '💬',
        description: 'Engage with colleagues, leave notes, and verify colleagues\' posts.',
      },
      {
        id: 'feed_delete_post',
        name: 'Delete Feed Posts',
        khName: 'លុបការបង្ហោះលើ Feed',
        icon: '🗑️',
        description: 'Remove accidental or outdated feed cards from the social wall.',
      },
      {
        id: 'feed_filter_tags',
        name: 'Filter by Activity Tags & Type',
        khName: 'ច្រោះតាមប្រភេទសកម្មភាព & ស្លាក (#Tags)',
        icon: '🏷️',
        description: 'Filter posts by Refills, Relocations, Expiry, or custom hashtags.',
      },
    ],
  },

  // ==========================================
  // 6. Mapping
  // ==========================================
  {
    id: 'mapping',
    name: 'Mapping',
    aliases: ['mappings', 'planogram'],
    khName: 'ការភ្ជាប់ទីតាំង & ប្លង់ហាង',
    icon: '🔗',
    description: 'Shelf mapping links connecting front store display shelves with warehouse reserve racks',
    features: [
      {
        id: 'mapping_view',
        name: 'View Shelf Mappings & Floor Plan',
        khName: 'មើលប្លង់ហាង & ផែនទីធ្នើរ',
        icon: '🗺️',
        description: 'Inspect visual planogram connections between store floor and stock room.',
      },
      {
        id: 'mapping_create',
        name: 'Assign Product to Shelf Location',
        khName: 'ភ្ជាប់ទំនិញទៅនឹងធ្នើរហាង & ឃ្លាំង',
        icon: '🔗',
        description: 'Create new mapping pairings linking a product SKU to a specific shelf slot.',
      },
      {
        id: 'mapping_delete',
        name: 'Unassign / Remove Mapping',
        khName: 'ផ្តាច់ការភ្ជាប់ទំនិញពីធ្នើរ',
        icon: '✂️',
        description: 'Delete slot mapping pairings when rotating seasonal or discontinued items.',
      },
      {
        id: 'mapping_bulk',
        name: 'Bulk Mapping & Auto-Fill',
        khName: 'ភ្ជាប់ទំនិញស្វ័យប្រវត្តិជាដុំ',
        icon: '⚡',
        description: 'Perform batch automated assignments across multiple shelves at once.',
      },
      {
        id: 'mapping_planogram_export',
        name: 'Export / Print Planogram Layout',
        khName: 'បោះពុម្ពប្លង់ Planogram & ផែនទី',
        icon: '🖨️',
        description: 'Generate high-resolution printable store layout sheets and shelf slot cards.',
      },
    ],
  },

  // ==========================================
  // 7. QR Labels
  // ==========================================
  {
    id: 'labels',
    name: 'QR Labels',
    aliases: ['label', 'qr labels', 'qr_labels', 'qr-labels', 'qrlabels'],
    khName: 'ស្លាក QR & បាកូដ',
    icon: '🏷️',
    description: 'High-density barcode and QR code generator for shelf rails, gondolas and pallets',
    features: [
      ...[
        ['store', 'Main Store', 'ហាងសំខាន់'],
        ['stock_room', 'Stock Room', 'ឃ្លាំងស្តុក'],
        ['warehouse', 'Warehouse', 'ឃ្លាំង'],
      ].map(([key, name, khName]) => ({
        id: `labels_area_${key}`, name: `${name} Labels`, khName: `ស្លាក ${khName}`, icon: '🖨️',
        description: `No Read: hide ${name} labels. View Only: preview. Modify: print labels for ${name} locations only.`,
      })),
      {
        id: 'labels_view',
        name: 'View QR & Barcode Labels',
        khName: 'មើលបាកូដ & ស្លាក QR Code',
        icon: '',
        description: 'Browse formatted shelf label previews, QR graphics, and coordinate badges.',
      },
      {
        id: 'labels_config',
        name: 'Configure Label Layouts & Sizes',
        khName: 'ការកំណត់ទំហំ & គំរូស្លាកបោះពុម្ព',
        icon: '⚙️',
        description: 'Configure A4 grid densities (3x8, 2x6, etc.), thermal roll specs, and formats.',
      },
      {
        id: 'labels_print',
        name: 'Print QR & Barcode Labels',
        khName: 'បោះពុម្ពស្លាក QR & Barcode',
        icon: '🖨️',
        description: 'General product-label printing. Location label printing requires Modify on the corresponding area above.',
      },
      {
        id: 'labels_batch',
        name: 'Batch Select & Mass Print',
        khName: 'ជ្រើសរើសបោះពុម្ពស្លាកជាក្រុម',
        icon: '📑',
        description: 'Select entire aisles, bays, or custom filtered sets for mass printing.',
      },
      {
        id: 'labels_export',
        name: 'Download / Export QR Code Graphics',
        khName: 'ទាញយក QR Code ជា PDF ឬរូបភាព',
        icon: '📥',
        description: 'Export vector SVG or PNG barcode assets for professional signage printing.',
      },
    ],
  },

  // ==========================================
  // 8. Users
  // ==========================================
  {
    id: 'users',
    name: 'Users',
    aliases: ['user', 'accounts'],
    khName: 'អ្នកប្រើប្រាស់ & សិទ្ធិ',
    icon: '👥',
    description: 'System user directory, staff accounts, password resets, and role privilege administration',
    features: [
      {
        id: 'users_view',
        name: 'View Users Directory',
        khName: 'មើលបញ្ជីអ្នកប្រើប្រាស់ក្នុងប្រព័ន្ធ',
        icon: '📋',
        description: 'Browse staff account profiles, usernames, assigned roles, and active states.',
      },
      {
        id: 'users_create',
        name: 'Create Staff User Account',
        khName: 'បង្កើតគណនីអ្នកប្រើប្រាស់ថ្មី',
        icon: '➕',
        description: 'Register new employee login credentials and assign initial roles.',
      },
      {
        id: 'users_edit',
        name: 'Edit User Profile & Status',
        khName: 'កែសម្រួលព័ត៌មានអ្នកប្រើប្រាស់ & ស្ថានភាព',
        icon: '✏️',
        description: 'Update full names, active/inactive toggle, and modify assigned roles.',
      },
      {
        id: 'users_reset_password',
        name: 'Reset Password & Force Change',
        khName: 'កំណត់ពាក្យសម្ងាត់ឡើងវិញ & បង្ខំប្តូរ',
        icon: '🔑',
        description: 'Generate temporary passwords and flag accounts for mandatory password update.',
      },
      {
        id: 'users_delete',
        name: 'Delete / Deactivate User Account',
        khName: 'លុប ឬផ្អាកគណនីបុគ្គលិក',
        icon: '🗑️',
        description: 'Permanently remove or suspend user login credentials.',
      },
      {
        id: 'users_role_manage',
        name: 'Role & Privilege Management',
        khName: 'គ្រប់គ្រងតួនាទី & កំណត់សិទ្ធិ (RBAC)',
        icon: '🛡️',
        description: 'Create custom roles and fine-tune No Read, View Only, and Modify privileges.',
      },
    ],
  },
];

/**
 * Normalizes any module key (e.g. 'locations' -> 'location', 'stocks' -> 'stock')
 */
export const LOCATION_AREAS = [
  { area: 'STORE', id: 'store_locations', name: 'Main Store Location Codes', khName: 'កូដទីតាំងហាងសំខាន់', icon: '🏪' },
  { area: 'STOCK_ROOM', id: 'stockroom_locations', name: 'Stock Room Location Codes', khName: 'កូដទីតាំងឃ្លាំងស្តុក', icon: '📦' },
  { area: 'WAREHOUSE', id: 'warehouse_locations', name: 'Warehouse Location Codes', khName: 'កូដទីតាំងឃ្លាំង', icon: '🏭' },
];
STORE_MODULES.splice(2, 0, ...LOCATION_AREAS.map((area) => ({
  ...area,
  description: `Independent access to ${area.name}. No access to other location areas is implied.`,
  features: [
    ['view', 'View and search codes', 'មើល និងស្វែងរកកូដ'],
    ['create', 'Create location codes', 'បង្កើតកូដទីតាំង'],
    ['edit', 'Edit codes and status', 'កែប្រែកូដ និងស្ថានភាព'],
    ['delete', 'Delete location codes', 'លុបកូដទីតាំង'],
    ['link', 'Link locations across areas', 'ភ្ជាប់ទីតាំងរវាងតំបន់'],
    ...(area.area === 'WAREHOUSE' ? [] : [
      ['import', 'Import / sync location codes', 'នាំចូលកូដទីតាំង'],
      ['export', 'Export location codes', 'នាំចេញកូដទីតាំង'],
      ['reset', 'Reset all codes in this area', 'កំណត់កូដទីតាំងឡើងវិញ'],
    ]),
  ].map(([action, name, khName]) => ({ id: `${area.id}_${action}`, name, khName, icon: area.icon,
    description: action === 'link' ? 'Requires link and edit access to both areas. Linked-code renames and deletions also affect the other area.' : `${name} in ${area.name} only.` })),
})));
STORE_MODULES.find((m) => m.id === 'stock').features.push(
  { id: 'stock_fixtures', name: 'Fixtures & Shelving', khName: 'ធ្នើរ និងបរិក្ខារ', icon: '🏗️', description: 'Manage fixtures and generate location codes. Location changes also require the target area permissions.' },
  { id: 'stock_alias_resolver', name: 'Location Alias Resolver', khName: 'ស្វែងរកកូដទីតាំង', icon: '', description: 'Resolve legacy location codes and aliases.' },
  { id: 'stock_refill_audit', name: 'Refill Activity & Verification Report', khName: 'របាយការណ៍ការបំពេញស្តុក', icon: '📜', description: 'Review and verify replenishment activity.' },
);

export const normalizeModuleKey = (key) => {
  if (!key) return '';
  const lower = String(key).trim().toLowerCase();

  for (const mod of STORE_MODULES) {
    if (mod.id === lower) return mod.id;
    if (mod.name.toLowerCase() === lower) return mod.id;
    if (mod.aliases && mod.aliases.some((a) => a.toLowerCase() === lower)) {
      return mod.id;
    }
  }

  // Common fallbacks
  if (lower.startsWith('loc')) return 'location';
  if (lower.startsWith('stock') || lower.startsWith('prod')) return 'stock';
  if (lower.startsWith('map')) return 'mapping';
  if (lower.startsWith('label') || lower.startsWith('qr')) return 'labels';
  if (lower.startsWith('user') || lower.startsWith('role')) return 'users';
  if (lower.startsWith('audit')) return 'audit';
  if (lower.startsWith('feed')) return 'feed';
  if (lower.startsWith('dash')) return 'dashboard';

  return lower;
};

/**
 * Generates default permissions structure for any preset
 */
export const createDefaultPermissions = (preset = 'NO_ACCESS') => {
  const modules = {};
  const features = {};

  STORE_MODULES.forEach((mod) => {
    let modLevel = PERMISSION_LEVELS.NO_ACCESS;

    if (preset === 'ADMIN') {
      modLevel = PERMISSION_LEVELS.MODIFY;
    } else if (preset === 'PURCHASE_SUPERVISOR') {
      modLevel = ['dashboard', 'stock', 'audit', 'store_locations', 'stockroom_locations', 'warehouse_locations'].includes(mod.id) ? PERMISSION_LEVELS.READ : PERMISSION_LEVELS.NO_ACCESS;
    } else if (preset === 'WAREHOUSE_OPERATIONS') {
      modLevel = mod.id === 'warehouse_locations' ? PERMISSION_LEVELS.MODIFY : PERMISSION_LEVELS.NO_ACCESS;
    } else if (preset === 'WAREHOUSE_ONLY') {
      modLevel = mod.id === 'warehouse_locations' ? PERMISSION_LEVELS.MODIFY : PERMISSION_LEVELS.NO_ACCESS;
    } else if (preset === 'AUDITOR' || preset === 'VIEW_ONLY') {
      modLevel = PERMISSION_LEVELS.READ;
    } else if (preset === 'OPERATIONS') {
      if (['users', 'warehouse_locations'].includes(mod.id)) modLevel = PERMISSION_LEVELS.NO_ACCESS;
      else if (mod.id === 'dashboard') modLevel = PERMISSION_LEVELS.READ;
      else modLevel = PERMISSION_LEVELS.MODIFY;
    } else if (preset === 'SHELF_STAFF') {
      if (['location', 'mapping', 'labels', 'feed', 'store_locations', 'stockroom_locations'].includes(mod.id)) {
        modLevel = PERMISSION_LEVELS.MODIFY;
      } else if (['stock', 'audit', 'dashboard'].includes(mod.id)) {
        modLevel = PERMISSION_LEVELS.READ;
      } else {
        modLevel = PERMISSION_LEVELS.NO_ACCESS;
      }
    }

    modules[mod.id] = modLevel;

    mod.features.forEach((feat) => {
      let featLevel = modLevel;
      if (preset === 'WAREHOUSE_OPERATIONS' && feat.id === 'stock_adjustment') featLevel = PERMISSION_LEVELS.MODIFY;
      if (preset === 'WAREHOUSE_OPERATIONS' && feat.id === 'stock_refill_mgmt') featLevel = PERMISSION_LEVELS.MODIFY;
      if (preset === 'WAREHOUSE_OPERATIONS' && feat.id.endsWith('_link')) featLevel = PERMISSION_LEVELS.NO_ACCESS;
      if (preset === 'WAREHOUSE_ONLY' && feat.id.endsWith('_link')) featLevel = PERMISSION_LEVELS.NO_ACCESS;
      if (preset === 'SHELF_STAFF') {
        if (
          feat.id === 'stock_refill_mgmt' ||
          feat.id === 'audit_discrepancy_log' ||
          feat.id === 'dashboard_quick_refill'
        ) {
          featLevel = PERMISSION_LEVELS.MODIFY;
        } else if (
          feat.id === 'location_delete' ||
          feat.id === 'stock_product_delete' ||
          feat.id === 'audit_reset'
        ) {
          featLevel = PERMISSION_LEVELS.NO_ACCESS;
        }
      } else if (preset === 'OPERATIONS') {
        if (feat.id === 'dashboard_quick_refill') {
          featLevel = PERMISSION_LEVELS.MODIFY;
        }
      }
      if (feat.id.startsWith('stock_deduct_')) {
        const area = feat.id.slice('stock_deduct_'.length);
        const allowed = preset === 'ADMIN' || (preset === 'WAREHOUSE_OPERATIONS' && ['warehouse', 'receiving'].includes(area)) || (preset === 'OPERATIONS' && ['store', 'stock_room', 'receiving'].includes(area)) || (preset === 'SHELF_STAFF' && ['store', 'stock_room'].includes(area));
        featLevel = allowed ? PERMISSION_LEVELS.MODIFY : PERMISSION_LEVELS.NO_ACCESS;
      }
      if (feat.id.startsWith('stock_transfer_')) {
        const allowed = preset === 'ADMIN' || (preset === 'WAREHOUSE_OPERATIONS' && ['stock_transfer_receiving_warehouse', 'stock_transfer_warehouse_stock_room'].includes(feat.id)) || (preset === 'OPERATIONS' && ['stock_transfer_warehouse_stock_room', 'stock_transfer_stock_room_store'].includes(feat.id)) || (preset === 'SHELF_STAFF' && feat.id === 'stock_transfer_stock_room_store');
        featLevel = allowed ? PERMISSION_LEVELS.MODIFY : PERMISSION_LEVELS.NO_ACCESS;
      }
      features[feat.id] = featLevel;
    });
  });

  return { modules, features };
};

/**
 * Standard Quick Presets for Role Creation
 */
export const ROLE_PRESETS = [
  { id: 'PURCHASE_SUPERVISOR', name: '🛒 Purchase Supervisor', khName: 'Purchase Supervisor', desc: 'Review catalog, quantities and reports; no stock changes or administration.', presetKey: 'PURCHASE_SUPERVISOR' },
  { id: 'ASSISTANT_STORE_MANAGER', name: '🏪 Assistant Store Manager', khName: 'Assistant Store Manager', desc: 'Daily store operations without user administration.', presetKey: 'OPERATIONS' },
  {
    id: 'WAREHOUSE_ONLY', name: '🏭 Warehouse Locations Only', khName: '🏭 កូដទីតាំងឃ្លាំងតែប៉ុណ្ណោះ',
    desc: 'Create, edit and delete Warehouse codes. No Main Store, Stock Room, inventory or cross-area link access.', presetKey: 'WAREHOUSE_ONLY',
  },
  {
    id: 'ADMIN',
    name: '👑 Administrator',
    khName: '👑 អ្នកគ្រប់គ្រងជាន់ខ្ពស់',
    desc: 'Full Modify everywhere across all modules and sub-features.',
    presetKey: 'ADMIN',
  },
  {
    id: 'AUDITOR',
    name: '👁️ Read-Only Auditor',
    khName: '👁️ សវនករមើលតែប៉ុណ្ណោះ',
    desc: 'View Only everywhere. Cannot edit, create or delete anything.',
    presetKey: 'AUDITOR',
  },
  {
    id: 'OPERATIONS',
    name: '📦 Stock & Store Ops',
    khName: '📦 ប្រតិបត្តិការស្តុក & ឃ្លាំង',
    desc: 'Modify on Location, Stock, Audit, Mapping & Labels. No Access to Users.',
    presetKey: 'OPERATIONS',
  },
  {
    id: 'SHELF_STAFF',
    name: '🛒 Floor Shelf Staff',
    khName: '🛒 បុគ្គលិកធ្នើរទំនិញ',
    desc: 'Modify Mapping, Labels, Feed & Refills. Read stock. No Access to Users.',
    presetKey: 'SHELF_STAFF',
  },
  {
    id: 'CLEAR',
    name: '🚫 Clear All (No Read)',
    khName: '🚫 បិទសិទ្ធិទាំងអស់',
    desc: 'Set all modules and features to No Read (NO_ACCESS).',
    presetKey: 'NO_ACCESS',
  },
];

/**
 * Backward compatibility: flatten into ROLE_PRIVILEGES_DATA
 */
export const ROLE_PRIVILEGES_DATA = STORE_MODULES.flatMap((mod) =>
  mod.features.map((feat) => ({
    id: feat.id,
    module: mod.name,
    category: mod.name,
    featureName: feat.name,
    secondLanguage: feat.khName,
    path: `/admin/${mod.id}`,
  }))
);

export const MODULE_LIST = ['All Modules', ...STORE_MODULES.map((m) => m.name)];

export const MODULE_GROUPS = STORE_MODULES.map((m) => ({
  module: m.name,
  icon: m.icon,
  categories: [
    {
      name: m.name,
      label: m.name,
      khLabel: m.khName,
    },
  ],
}));

export const HIERARCHICAL_PERMISSIONS_TREE = STORE_MODULES.map((m) => ({
  module: m.name,
  icon: m.icon,
  secondLanguage: m.khName,
  sections: [
    {
      name: m.name,
      label: m.name,
      secondLanguage: m.khName,
      actions: m.features.map((f) => ({
        id: f.id,
        name: f.name,
        secondLanguage: f.khName,
        module: m.name,
        category: m.name,
        path: `/admin/${m.id}`,
      })),
    },
  ],
}));
