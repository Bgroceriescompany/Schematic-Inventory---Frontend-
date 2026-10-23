/**
 * Fallback Terms & Condition data displayed when the backend is not reachable.
 * The shape matches TermsConditionDto from the Spring Boot API.
 */
export const FALLBACK_TERMS_CONDITIONS = [
  {
    id: 1,
    code: 'TC-001',
    description: 'Sale Return Policy',
    secondLanguage: 'គោលការណ៍ត្រឡប់ទំនិញ',
    active: true,
  },
  {
    id: 2,
    code: 'TC-002',
    description: 'Customer Credit Terms',
    secondLanguage: 'លក្ខខណ្ឌឥណទានអតិថិជន',
    active: true,
  },
  {
    id: 3,
    code: 'TC-003',
    description: 'Supplier Vendor Terms',
    secondLanguage: 'លក្ខខណ្ឌអ្នកផ្គត់ផ្គង់',
    active: true,
  },
  {
    id: 4,
    code: 'TC-004',
    description: 'Freshness Guarantee',
    secondLanguage: 'ការធានាភាពស្រស់',
    active: true,
  },
  {
    id: 5,
    code: 'TC-005',
    description: 'Privacy Policy',
    secondLanguage: 'គោលការណ៍ឯកជនភាព',
    active: false,
  },
]
