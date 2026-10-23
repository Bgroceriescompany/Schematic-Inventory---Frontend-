// Fallback initial Approval Types
export const FALLBACK_APPROVAL_TYPES = [
  {
    id: 1,
    code: 'AT-001',
    description: 'Cash & Retail Price Discrepancy Verification',
    approvalType: 'Under price',
    minimumVerify: 1,
    minimumApprove: 1,
    active: true,
    verifyUsers: [
      { id: 101, username: 'piseth.c', firstName: 'Piseth', lastName: 'Chan', phone: '+855 (0) 12 888 902' },
    ],
    approveUsers: [
      { id: 102, username: 'ADMIN', firstName: 'CHAN', lastName: 'DINA', phone: '089669366' },
    ],
  },
  {
    id: 2,
    code: 'AT-002',
    description: 'Supplier Advance & Down Payment Sign-off',
    approvalType: 'Supplier Deposit',
    minimumVerify: 1,
    minimumApprove: 2,
    active: true,
    verifyUsers: [
      { id: 201, username: 'sreynoch.h', firstName: 'Sreynoch', lastName: 'Heng', phone: '+855 (0) 23 888 901' },
    ],
    approveUsers: [
      { id: 202, username: 'ADMIN', firstName: 'CHAN', lastName: 'DINA', phone: '089669366' },
      { id: 203, username: 'piseth.c', firstName: 'Piseth', lastName: 'Chan', phone: '+855 (0) 12 888 902' },
    ],
  },
  {
    id: 3,
    code: 'AT-003',
    description: 'Wholesale & B2B Customer Credit Limit Approval',
    approvalType: 'Customer Credit',
    minimumVerify: 1,
    minimumApprove: 1,
    active: true,
    verifyUsers: [
      { id: 301, username: 'piseth.c', firstName: 'Piseth', lastName: 'Chan', phone: '+855 (0) 12 888 902' },
    ],
    approveUsers: [
      { id: 302, username: 'ADMIN', firstName: 'CHAN', lastName: 'DINA', phone: '089669366' },
    ],
  },
  {
    id: 4,
    code: 'AT-004',
    description: 'Direct Vendor Bill Payment Authorization',
    approvalType: 'Bill payment',
    minimumVerify: 2,
    minimumApprove: 1,
    active: true,
    verifyUsers: [
      { id: 401, username: 'sreynoch.h', firstName: 'Sreynoch', lastName: 'Heng', phone: '+855 (0) 23 888 901' },
      { id: 402, username: 'piseth.c', firstName: 'Piseth', lastName: 'Chan', phone: '+855 (0) 12 888 902' },
    ],
    approveUsers: [
      { id: 403, username: 'ADMIN', firstName: 'CHAN', lastName: 'DINA', phone: '089669366' },
    ],
  },
  {
    id: 5,
    code: 'AT-005',
    description: 'Inter-Store Transfer & Warehouse Dispatch',
    approvalType: 'Transfer Product',
    minimumVerify: 1,
    minimumApprove: 1,
    active: true,
    verifyUsers: [
      { id: 501, username: 'piseth.c', firstName: 'Piseth', lastName: 'Chan', phone: '+855 (0) 12 888 902' },
    ],
    approveUsers: [
      { id: 502, username: 'ADMIN', firstName: 'CHAN', lastName: 'DINA', phone: '089669366' },
    ],
  },
]

// Fallback search users list
export const FALLBACK_SEARCH_USERS = [
  {
    id: 1,
    username: 'ADMIN',
    firstName: 'CHAN',
    lastName: 'DINA',
    fullName: 'CHAN DINA',
    role: 'Administrator',
    email: 'bmart24hcambodia@gmail.com',
    phoneNumber: '089669366',
    enabled: true,
  },
  {
    id: 2,
    username: 'piseth.c',
    firstName: 'Piseth',
    lastName: 'Chan',
    fullName: 'Piseth Chan',
    role: 'Store Manager',
    email: 'piseth.chan@bgroceries.com',
    phoneNumber: '+855 (0) 12 888 902',
    enabled: true,
  },
  {
    id: 3,
    username: 'sreynoch.h',
    firstName: 'Sreynoch',
    lastName: 'Heng',
    fullName: 'Sreynoch Heng',
    role: 'Senior Accountant',
    email: 'sreynoch.h@bgroceries.com',
    phoneNumber: '+855 (0) 23 888 901',
    enabled: true,
  },
  {
    id: 4,
    username: 'sophanith.p',
    firstName: 'Sophanith',
    lastName: 'Poul',
    fullName: 'Sophanith Poul',
    role: 'Inventory Auditor',
    email: 'sophanith@bgroceries.com',
    phoneNumber: '+855 (0) 12 793 921',
    enabled: true,
  },
  {
    id: 5,
    username: 'Badmin',
    firstName: 'Badmin',
    lastName: 'Administrator',
    fullName: 'Badmin Administrator',
    role: 'Super Administrator',
    email: 'admin@bgroceries.com',
    phoneNumber: '+855 (0) 12 793 921',
    enabled: true,
  },
]
