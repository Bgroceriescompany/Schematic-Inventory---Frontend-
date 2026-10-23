export const FALLBACK_OUTLETS = [
  {
    id: 1,
    code: 'OUT-001',
    description: 'Koh Norea',
    secondLanguage: 'កោះនរា',
    address: "B' Groceries Hyperstore",
    city: 'Phnom Penh',
    active: true,
  },
  {
    id: 2,
    code: 'OUT-002',
    description: "B'mart Warhouse 271",
    secondLanguage: 'ប៊ីម៉ាត ឃ្លាំង ២៧១',
    address: '#128 St. 598 Sangkat Boeung Kak II, Khan Toul Kork',
    city: 'Phnom Penh',
    active: true,
  },
  {
    id: 3,
    code: 'OUT-003',
    description: 'Main Mart Toul Kork',
    secondLanguage: 'សាខាទួលគោក',
    address: '#128 St. 598 Sangkat Boeung Kak II, Khan Toul Kork',
    city: 'Phnom Penh',
    active: true,
  },
  {
    id: 4,
    code: 'OUT-004',
    description: 'BKK1 Flagship Store',
    secondLanguage: 'សាខាបឹងកេងកង១',
    address: '#45 St. 57, BKK1, Khan Chamkarmon',
    city: 'Phnom Penh',
    active: true,
  },
  {
    id: 5,
    code: 'OUT-005',
    description: 'Sen Sok Mega Outlet',
    secondLanguage: 'សាខាសែនសុខ មេហ្គា',
    address: 'Street 1003, Khan Sen Sok',
    city: 'Phnom Penh',
    active: true,
  },
]

export const getStoredLiveOutlets = () => {
  try {
    const cached = localStorage.getItem('bg_outlets_cache')
    if (cached) {
      const parsed = JSON.parse(cached)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch {}
  return FALLBACK_OUTLETS
}

export const saveStoredLiveOutlets = (outlets) => {
  try {
    if (Array.isArray(outlets) && outlets.length > 0) {
      localStorage.setItem('bg_outlets_cache', JSON.stringify(outlets))
    }
  } catch {}
}
