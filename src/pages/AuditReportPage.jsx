import { requestDeleteConfirmation } from '../utils/confirmDelete';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { PageHeader, StatCard, StatGrid } from '../components/ui';
import { CameraBarcodeScannerModal } from '../components/CameraBarcodeScannerModal';
import { useStore } from '../mapping/store';
import { useAuth } from '../mapping/auth';
import { useRoles } from '../mapping/roles';
import { useLang } from '../mapping/i18n';
import { auditPostAPI } from '../api/api';
import {
  getAuditPosts,
  getAuditMetrics,
  getUnreadAuditInfo,
  markAuditPostAsRead,
  markAllAuditPostsAsRead,
  createAuditPost,
  toggleLikeAuditPost,
  addCommentToAuditPost,
  deleteAuditPost,
  updatePostStatus,
  exportAuditFeedToExcel,
  compressProofImage,
} from '../services/auditService';
import './AuditReport.css';

// Preset standard store items for immediate autocomplete if catalog is empty
const DEFAULT_STORE_PRODUCTS = [
  {
    sku: 'COKE-330',
    name: 'Coca-Cola Original 330ml Can',
    category: 'Beverages',
    unit: 'cans',
    image: 'https://images.unsplash.com/photo-1629203851122-3726ecdf080e?w=200&h=200&fit=crop',
    locationCode: 'GRC-R01-S-B02-C01-P03',
  },
  {
    sku: 'MILK-1000',
    name: 'Farm Fresh Pure Whole Milk 1L',
    category: 'Daily & Dairy',
    unit: 'bottles',
    image: 'https://images.unsplash.com/photo-1563636619-e9143da7973b?w=200&h=200&fit=crop',
    locationCode: 'DD-R02-N-B01-C02-P04',
  },
  {
    sku: 'CHIPS-184',
    name: "Lay's Classic Crispy Potato Chips 184g",
    category: 'Special Promotion',
    unit: 'bags',
    image: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?w=200&h=200&fit=crop',
    locationCode: 'PRO-R01-S-B04-C03-P01',
  },
  {
    sku: 'KETCHUP-500',
    name: 'Heinz Tomato Ketchup Squeeze Bottle 500g',
    category: 'Grocery',
    unit: 'bottles',
    image: 'https://images.unsplash.com/photo-1589367920969-ab8e050bbb04?w=200&h=200&fit=crop',
    locationCode: 'GRC-R03-S-B01-C01-P05',
  },
  {
    sku: 'APPLE-FUJI',
    name: 'Fresh Premium Fuji Apples (Pack of 4)',
    category: 'Perishable',
    unit: 'packs',
    image: 'https://images.unsplash.com/photo-1519996529931-28324d5a630e?w=200&h=200&fit=crop',
    locationCode: 'PERA-R01-N-B02-C01-P01',
  },
  {
    sku: 'WATER-500',
    name: 'Natural Mineral Spring Water 500ml',
    category: 'Beverages',
    unit: 'bottles',
    image: 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?w=200&h=200&fit=crop',
    locationCode: 'GRC-R01-S-B01-C01-P01',
  },
  {
    sku: 'BREAD-WHOLE',
    name: 'Artisan Whole Wheat Toast Bread 400g',
    category: 'Perishable',
    unit: 'loaves',
    image: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?w=200&h=200&fit=crop',
    locationCode: 'PERA-R02-S-B01-C01-P02',
  },
  {
    sku: 'RICE-JASMINE',
    name: 'Cambodian Premium Jasmine Rice 5kg',
    category: 'Grocery',
    unit: 'bags',
    image: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=200&h=200&fit=crop',
    locationCode: 'GRC-R04-N-B02-C01-P01',
  },
];

const DEFAULT_STORE_LOCATIONS = [
  { code: 'GRC-R01-S-B02-C01-P03', name: 'Grocery · Round 01 · Bay 02 · Tier 1' },
  { code: 'DD-R02-N-B01-C02-P04', name: 'Daily & Dairy · Round 02 · Chiller Bay 01' },
  { code: 'PRO-R01-S-B04-C03-P01', name: 'Special Promotion · Promotional Gondola 04' },
  { code: 'GRC-R03-S-B01-C01-P05', name: 'Grocery · Round 03 · Bay 01 · Tier 1' },
  { code: 'PERA-R01-N-B02-C01-P01', name: 'Perishable · Round 01 · Fresh Table 02' },
  { code: 'SR-Z01-BAY02-T01', name: 'Stock Room · Zone 01 · Pallet Bay 02' },
  { code: 'SR-Z02-BAY04-T02', name: 'Stock Room · Zone 02 · Cold Storage' },
];

export default function AuditReportPage({ onNavigateTab }) {
  const { db, setActiveLocationCode } = useStore();
  const { user } = useAuth();
  const { t, lang } = useLang();
  const isKh = lang === 'km' || lang === 'kh';
  const { isRoleAdmin } = useRoles();
  // Always allow all logged-in staff to post and interact on the Store Audit & Refill Social Feed
  const canPostOrModify = true;

  // Audit state
  const [posts, setPosts] = useState(getAuditPosts);
  const [metrics, setMetrics] = useState(() => getAuditMetrics());
  const [unreadInfo, setUnreadInfo] = useState(() => getUnreadAuditInfo());

  // Listen to external/background updates (including Refill & Deduct actions)
  useEffect(() => {
    const handleUpdate = () => {
      const p = getAuditPosts();
      setPosts(p);
      setMetrics(getAuditMetrics(p));
      setUnreadInfo(getUnreadAuditInfo(p));
    };
    window.addEventListener('store_audit_updated', handleUpdate);
    window.addEventListener('refill_history_updated', handleUpdate);
    window.addEventListener('store_audit_seen_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('store_audit_updated', handleUpdate);
      window.removeEventListener('refill_history_updated', handleUpdate);
      window.removeEventListener('store_audit_seen_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  // Filter & Search state
  const [activeTab, setActiveTab] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState('');
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [todayOnly, setTodayOnly] = useState(false);
  const [photoOnly, setPhotoOnly] = useState(false);
  const [sortBy, setSortBy] = useState('NEWEST'); // NEWEST, OLDEST, QTY_CHANGE, POPULAR

  // Comment input per post
  const [expandedComments, setExpandedComments] = useState(() => new Set());
  const [commentInputs, setCommentInputs] = useState({});

  // Toast feedback
  const [toastMessage, setToastMessage] = useState('');
  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3000);
  };

  // Lightbox modal state for proof pictures
  const [lightboxPhoto, setLightboxPhoto] = useState(null);

  // Full Audit Dossier modal state
  const [selectedDossierPost, setSelectedDossierPost] = useState(null);

  // Barcode / QR Scanner Modal
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerTarget, setScannerTarget] = useState('search'); // 'search' | 'composer_product' | 'composer_location'

  // Composer Modal State
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const publishingRef = useRef(false);
  const [composerForm, setComposerForm] = useState({
    type: 'REFILL',
    locationCode: '',
    locationName: '',
    stockRoomCode: 'R1-G1-S1',
    productSku: '',
    barcode: '',
    brand: '',
    productName: '',
    productCategory: 'Grocery',
    productImage: '',
    batchLot: `LOT-${new Date().getFullYear()}-10A`,
    expiryDate: '2027-12-31',
    reason: 'Scheduled Floor Shelf Replenishment',
    quantityBefore: 4,
    quantityChange: 24,
    quantityAfter: 28,
    unit: 'cans',
    status: 'VERIFIED',
    proofBadge: '📸 Shelf Facing Photo Verified',
    note: '',
    tags: '#Refill, #Beverage, #FIFO',
  });

  // Autocomplete dropdown state in composer
  const [showProductDropdown, setShowProductDropdown] = useState(false);
  const [showLocationDropdown, setShowLocationDropdown] = useState(false);
  const productDropdownRef = useRef(null);
  const locationDropdownRef = useRef(null);
  const fileInputRef = useRef(null);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (productDropdownRef.current && !productDropdownRef.current.contains(e.target)) {
        setShowProductDropdown(false);
      }
      if (locationDropdownRef.current && !locationDropdownRef.current.contains(e.target)) {
        setShowLocationDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Combined product catalog for autocomplete
  const availableProducts = useMemo(() => {
    const fromDb = Array.isArray(db?.products) && db.products.length > 0 ? db.products : [];
    const merged = [...fromDb];
    // Add default products if not already present
    DEFAULT_STORE_PRODUCTS.forEach((dp) => {
      if (!merged.some((p) => String(p.sku || '').toUpperCase() === dp.sku.toUpperCase())) {
        merged.push(dp);
      }
    });

    return merged.map((p) => ({
      sku: p.sku || '',
      name: p.name || p.nameEn || p.nameKh || 'Item',
      category: p.category || 'Grocery',
      unit: p.unit || 'units',
      image: p.image || p.imageUrl || '',
      locationCode: p.locationCode || p.assignedLocation || '',
    }));
  }, [db?.products]);

  // Combined location list for autocomplete
  const availableLocations = useMemo(() => {
    const fromDb = Array.isArray(db?.locationCodes) && db.locationCodes.length > 0 ? db.locationCodes : [];
    const merged = [...fromDb];
    DEFAULT_STORE_LOCATIONS.forEach((dl) => {
      if (!merged.some((l) => String(l.code || '').toUpperCase() === dl.code.toUpperCase())) {
        merged.push(dl);
      }
    });

    return merged.map((l) => ({
      code: l.code || '',
      name: l.name || l.code || '',
      type: l.type || 'SHELF',
    }));
  }, [db?.locationCodes]);

  // Filtered product suggestions
  const productSuggestions = useMemo(() => {
    const query = (composerForm.productSku || composerForm.productName || '').trim().toLowerCase();
    if (!query) return availableProducts.slice(0, 8);
    return availableProducts
      .filter((p) => p.sku.toLowerCase().includes(query) || p.name.toLowerCase().includes(query))
      .slice(0, 8);
  }, [availableProducts, composerForm.productSku, composerForm.productName]);

  // Filtered location suggestions
  const locationSuggestions = useMemo(() => {
    const query = (composerForm.locationCode || '').trim().toLowerCase();
    if (!query) return availableLocations.slice(0, 8);
    return availableLocations
      .filter((l) => l.code.toLowerCase().includes(query) || l.name.toLowerCase().includes(query))
      .slice(0, 8);
  }, [availableLocations, composerForm.locationCode]);

  // Relative time formatter
  const formatTimeAgo = (iso) => {
    try {
      const diffMin = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
      if (diffMin < 1) return isKh ? 'អម្បាញ់មិញ' : 'Just now';
      if (diffMin < 60) return isKh ? `${diffMin} នាទីមុន` : `${diffMin}m ago`;
      const diffHour = Math.floor(diffMin / 60);
      if (diffHour < 24) return isKh ? `${diffHour} ម៉ោងមុន` : `${diffHour}h ago`;
      const diffDay = Math.floor(diffHour / 24);
      return isKh ? `${diffDay} ថ្ងៃមុន` : `${diffDay}d ago`;
    } catch {
      return '';
    }
  };

  // Helper to test if item was created today
  const isCreatedToday = (iso) => {
    if (!iso) return false;
    const d = new Date(iso);
    const now = new Date();
    return (
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear()
    );
  };

  // Compute live counts per tab
  const tabCounts = useMemo(() => {
    const counts = {
      ALL: posts.length,
      REFILL: 0,
      DEDUCT: 0,
      STOCK_AUDIT: 0,
      DISCREPANCY: 0,
      RELOCATION: 0,
      EXPIRY_CHECK: 0,
      MY_POSTS: 0,
      ATTENTION: 0,
    };
    posts.forEach((p) => {
      const isDed =
        p.type === 'DEDUCT' ||
        Number(p.quantityChange) < 0 ||
        (p.note && p.note.includes('[Deduction/Issue:'));
      if (isDed) counts.DEDUCT++;
      else if (p.type === 'REFILL') counts.REFILL++;
      if (p.type === 'STOCK_AUDIT') counts.STOCK_AUDIT++;
      if (p.type === 'DISCREPANCY' || p.status === 'FLAGGED') counts.DISCREPANCY++;
      if (p.type === 'RELOCATION') counts.RELOCATION++;
      if (p.type === 'EXPIRY_CHECK') counts.EXPIRY_CHECK++;
      if (p.author?.username === user?.username) counts.MY_POSTS++;
      if (p.status === 'FLAGGED' || p.status === 'PENDING_REVIEW') counts.ATTENTION++;
    });
    return counts;
  }, [posts, user?.username]);

  // Attention queue items (discrepancies needing resolution)
  const attentionPosts = useMemo(() => {
    return posts.filter((p) => p.status === 'FLAGGED' || p.status === 'PENDING_REVIEW');
  }, [posts]);

  // Filter & sort posts
  const filteredPosts = useMemo(() => {
    let result = posts.filter((post) => {
      const isDed =
        post.type === 'DEDUCT' ||
        Number(post.quantityChange) < 0 ||
        (post.note && post.note.includes('[Deduction/Issue:'));

      // Tab filter
      if (activeTab === 'REFILL' && (post.type !== 'REFILL' || isDed)) return false;
      if (activeTab === 'DEDUCT' && !isDed) return false;
      if (activeTab === 'STOCK_AUDIT' && post.type !== 'STOCK_AUDIT') return false;
      if (activeTab === 'DISCREPANCY' && post.type !== 'DISCREPANCY' && post.status !== 'FLAGGED') return false;
      if (activeTab === 'RELOCATION' && post.type !== 'RELOCATION') return false;
      if (activeTab === 'EXPIRY_CHECK' && post.type !== 'EXPIRY_CHECK') return false;
      if (activeTab === 'MY_POSTS' && post.author?.username !== user?.username) return false;

      // Quick attention toggle
      if (attentionOnly && post.status !== 'FLAGGED' && post.status !== 'PENDING_REVIEW') {
        return false;
      }

      // Quick today toggle
      if (todayOnly && !isCreatedToday(post.createdAt)) {
        return false;
      }

      // Photo proof toggle
      if (photoOnly && !(post.photoProof || post.photo)) {
        return false;
      }

      // Tag filter
      if (selectedTag) {
        const hasTag = (post.tags || []).some((t) => t.toLowerCase() === selectedTag.toLowerCase());
        if (!hasTag) return false;
      }

      // Search query filter (includes SKU, barcode, location, linked stockroom, batch/lot, movement ID, author, notes)
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const hay = [
          post.id,
          post.movementId,
          post.productName,
          post.productSku,
          post.barcode,
          post.brand,
          post.productCategory,
          post.locationCode,
          post.locationName,
          post.stockRoomCode,
          post.sourceLocation,
          post.batchLot,
          post.reason,
          post.author?.fullName,
          post.author?.username,
          post.note,
          ...(post.tags || []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) {
          return false;
        }
      }

      return true;
    });

    // Sorting
    result.sort((a, b) => {
      if (sortBy === 'OLDEST') {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
      if (sortBy === 'QTY_CHANGE') {
        const aChange = Math.abs(Number(a.quantityChange) || 0);
        const bChange = Math.abs(Number(b.quantityChange) || 0);
        return bChange - aChange;
      }
      if (sortBy === 'POPULAR') {
        const aScore = (a.likes?.length || 0) + (a.comments?.length || 0);
        const bScore = (b.likes?.length || 0) + (b.comments?.length || 0);
        return bScore - aScore;
      }
      // Default: NEWEST
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return result;
  }, [posts, activeTab, attentionOnly, todayOnly, photoOnly, selectedTag, searchQuery, sortBy, user?.username]);

  // Handle Like Post
  const handleLike = (postId) => {
    toggleLikeAuditPost(postId, user?.username);
  };

  // Toggle comments expand
  const toggleComments = (postId) => {
    setExpandedComments((prev) => {
      const next = new Set(prev);
      if (next.has(postId)) {
        next.delete(postId);
      } else {
        next.add(postId);
      }
      return next;
    });
  };

  // Submit comment
  const handleAddComment = (postId) => {
    const text = commentInputs[postId];
    if (!text || !text.trim()) return;
    addCommentToAuditPost(postId, text, user);
    setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
    setExpandedComments((prev) => new Set(prev).add(postId));
  };

  // Quick Reaction Comment
  const handleQuickReaction = (postId, reactionText) => {
    addCommentToAuditPost(postId, reactionText, user);
    setExpandedComments((prev) => new Set(prev).add(postId));
    showToast(isKh ? `បានបន្ថែមប្រតិកម្ម៖ ${reactionText}` : `Added reaction: ${reactionText}`);
  };

  // 1-Click Status Resolution
  const handleResolveStatus = (postId) => {
    updatePostStatus(postId, 'VERIFIED', user);
    showToast(isKh ? '✅ បានផ្ទៀងផ្ទាត់ និងដោះស្រាយបញ្ហាដោយជោគជ័យ!' : '✅ Status verified & marked as resolved!');
  };

  const handleFlagStatus = (postId) => {
    updatePostStatus(postId, 'FLAGGED', user);
    showToast(isKh ? '⚠️ បានដាក់ស្លាកបញ្ហាសម្រាប់ការត្រួតពិនិត្យ' : '⚠️ Post flagged for supervisor inspection.');
  };

  // Handle Copy Report Link / ID
  const handleCopyId = (postId) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(`Audit Ref: #${postId}`);
      showToast(isKh ? `បានចម្លងកូដសវនកម្ម #${postId}` : `Copied Audit Ref #${postId} to clipboard!`);
    }
  };

  // Barcode / QR Scan Handler
  const handleBarcodeScan = (scannedCode) => {
    setScannerOpen(false);
    if (!scannedCode) return;
    const clean = scannedCode.trim();

    if (scannerTarget === 'search') {
      setSearchQuery(clean);
      showToast(isKh ? `បានស្កេន៖ ${clean}` : `Scanned: ${clean}`);
    } else if (scannerTarget === 'composer_product') {
      // Find matching product
      const found = availableProducts.find(
        (p) => p.sku.toLowerCase() === clean.toLowerCase() || (p.barcode && p.barcode === clean)
      );
      if (found) {
        selectProduct(found);
      } else {
        setComposerForm((prev) => ({ ...prev, productSku: clean }));
      }
      showToast(isKh ? `បានបញ្ចូល SKU៖ ${clean}` : `Selected Product SKU: ${clean}`);
    } else if (scannerTarget === 'composer_location') {
      const foundLoc = availableLocations.find(
        (l) => l.code.toLowerCase() === clean.toLowerCase()
      );
      if (foundLoc) {
        selectLocation(foundLoc);
      } else {
        setComposerForm((prev) => ({ ...prev, locationCode: clean, locationName: `Shelf ${clean}` }));
      }
      showToast(isKh ? `បានបញ្ចូលទីតាំង៖ ${clean}` : `Selected Location: ${clean}`);
    }
  };

  // Select product from autocomplete
  const selectProduct = (p) => {
    setComposerForm((prev) => {
      const updated = {
        ...prev,
        productSku: p.sku,
        productName: p.name,
        productCategory: p.category || 'Grocery',
        unit: p.unit || 'cans',
        productImage: p.image || prev.productImage,
      };
      // Auto-assign location if already assigned and composer location is empty
      if (p.locationCode && !prev.locationCode) {
        updated.locationCode = p.locationCode;
        updated.locationName = `Shelf ${p.locationCode}`;
      }
      return updated;
    });
    setShowProductDropdown(false);
  };

  // Select location from autocomplete
  const selectLocation = (l) => {
    setComposerForm((prev) => ({
      ...prev,
      locationCode: l.code,
      locationName: l.name || `Shelf ${l.code}`,
    }));
    setShowLocationDropdown(false);
  };

  // Handle Photo File Upload
  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (e.target) e.target.value = '';
    if (!file) return;
    const compressed = await compressProofImage(file);
    if (compressed) {
      setComposerForm((prev) => ({
        ...prev,
        productImage: compressed,
        proofBadge: '📸 Shelf Facing Photo Verified',
      }));
      showToast(isKh ? 'រូបភាពបញ្ជាក់ត្រូវបានភ្ជាប់!' : 'Proof photo attached successfully!');
    }
  };

  // Handle Create Post
  const handlePublishPost = async (e) => {
    e.preventDefault();
    if (publishingRef.current) return;
    publishingRef.current = true;
    setIsPublishing(true);
    try {
    const tagArray = composerForm.tags
      .split(/[, ]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .map((t) => (t.startsWith('#') ? t : `#${t}`));

    const postData = {
        type: composerForm.type,
        locationCode: composerForm.locationCode || 'GRC-R01-S-B02-C01-P03',
        locationName: composerForm.locationName || `Shelf Location ${composerForm.locationCode || 'GRC-R01'}`,
        stockRoomCode: composerForm.stockRoomCode || 'R1-G1-S1',
        productSku: composerForm.productSku || 'SKU-GEN',
        barcode: composerForm.barcode || '',
        brand: composerForm.brand || composerForm.productCategory,
        productName: composerForm.productName || 'Store Inventory Item',
        productCategory: composerForm.productCategory,
        productImage: composerForm.productImage,
        photoProof: composerForm.productImage?.startsWith('data:image/') ? composerForm.productImage : null,
        batchLot: composerForm.batchLot || `LOT-${new Date().getFullYear()}-10A`,
        expiryDate: composerForm.expiryDate || '2027-12-31',
        reason: composerForm.reason || 'Routine Store Operations Log',
        quantityBefore: composerForm.quantityBefore,
        quantityChange: composerForm.quantityChange,
        quantityAfter: composerForm.quantityAfter,
        unit: composerForm.unit || 'units',
        status: composerForm.status,
        proofBadge: composerForm.proofBadge,
        note: composerForm.note,
        tags: tagArray.length > 0 ? tagArray : [`#${composerForm.type}`, '#StoreOps'],
      };
    const saved = await auditPostAPI.create({
      id: `AUD-${crypto.randomUUID()}`,
      type: postData.type,
      authorUsername: user.username,
      authorFullName: user.fullName || user.username,
      authorRole: user.role,
      locationCode: postData.locationCode,
      mainStoreLocationCode: postData.locationCode,
      stockRoomLocationCode: postData.stockRoomCode,
      locationName: postData.locationName,
      productSku: postData.productSku,
      productName: postData.productName,
      productCategory: postData.productCategory,
      productImage: postData.productImage,
      photoProofUrl: postData.photoProof,
      quantityBefore: Number(postData.quantityBefore) || 0,
      quantityAfter: Number(postData.quantityAfter) || 0,
      quantityChange: Number(postData.quantityChange) || 0,
      unit: postData.unit,
      status: postData.status,
      note: postData.note,
      tagsJson: JSON.stringify(postData.tags),
    });
    if (!saved?.success || !saved?.data?.id) throw new Error(saved?.message || 'The audit post was not saved.');
    createAuditPost({ ...postData, backendId: saved.data.id }, user);

    setIsComposerOpen(false);
    showToast(isKh ? '✨ បានបង្ហោះរបាយការណ៍សវនកម្មដោយជោគជ័យ!' : '✨ Audit report published to company feed!');
    } catch (error) {
      showToast(error.message || 'Could not publish the audit post. Please try again.');
    } finally {
      publishingRef.current = false;
      setIsPublishing(false);
    }
  };

  // Quick Open Composer for specific type
  const openComposerForType = (type) => {
    const defaultProduct = availableProducts[0] || DEFAULT_STORE_PRODUCTS[0];
    setComposerForm((prev) => {
      const isRefill = type === 'REFILL';
      const isDeduct = type === 'DEDUCT';
      const isAudit = type === 'STOCK_AUDIT';
      const isDiscrepancy = type === 'DISCREPANCY';
      const isRelocation = type === 'RELOCATION';

      const before = isRefill ? 4 : isDeduct ? 20 : isDiscrepancy ? 20 : 30;
      const change = isRefill ? 24 : isDeduct ? -4 : isDiscrepancy ? -2 : 0;
      const after = isRefill ? 28 : isDeduct ? 16 : isDiscrepancy ? 18 : 30;

      return {
        ...prev,
        type,
        productSku: prev.productSku || defaultProduct.sku,
        productName: prev.productName || defaultProduct.name,
        productCategory: prev.productCategory || defaultProduct.category,
        productImage: prev.productImage || defaultProduct.image,
        locationCode: prev.locationCode || defaultProduct.locationCode || 'GRC-R01-S-B02-C01-P03',
        locationName: prev.locationName || `Shelf ${prev.locationCode || defaultProduct.locationCode || 'GRC-R01'}`,
        stockRoomCode: prev.stockRoomCode || 'R1-G1-S1',
        batchLot: prev.batchLot || `LOT-${new Date().getFullYear()}-10A`,
        expiryDate: prev.expiryDate || '2027-12-31',
        reason: isRefill
          ? 'Scheduled Floor Shelf Replenishment (Stock Room ➔ Store)'
          : isDeduct
          ? 'Inventory Deduction / Issue from Shelf'
          : isAudit
          ? 'Scheduled Physical Cycle Count Verification'
          : isDiscrepancy
          ? 'Physical Count Discrepancy / Damaged Units Quarantined'
          : isRelocation
          ? 'Promotional Gondola Planogram Relocation'
          : 'Bi-Weekly Shelf Quality & Expiry Date Audit',
        quantityBefore: before,
        quantityChange: change,
        quantityAfter: after,
        unit: prev.unit || defaultProduct.unit || 'cans',
        status: isDiscrepancy ? 'FLAGGED' : 'VERIFIED',
        proofBadge: isRefill
          ? '📸 Shelf Facing Photo Verified'
          : isDeduct
          ? '📤 Verified Stock Deduction'
          : isAudit
          ? ' Shelf Count Verified'
          : isDiscrepancy
          ? '⚠️ Discrepancy Logged'
          : isRelocation
          ? '🏷️ QR Barcode Shelf Affixed'
          : '✅ Quality & Expiry Verified',
        note: isRefill
          ? 'Completed full shelf refill from linked Stock Room R1-G1-S1. FIFO verified and front facings aligned.'
          : isDeduct
          ? '[Deduction/Issue: Stock Issue] Deducted units from shelf slot and updated warehouse ledger.'
          : isAudit
          ? 'Conducted scheduled physical cycle count audit. Quantities match ledger.'
          : isDiscrepancy
          ? 'Physical count discrepancy identified during inspection. Sent damaged units to quarantine.'
          : isRelocation
          ? 'Relocated SKU to promotional shelf. Shelf QR tag scanned and verified.'
          : 'Verified shelf facing, legible price tags, and valid expiration dates.',
        tags: isRefill
          ? '#Refill, #FIFO, #Beverage, #StockRoomLinked'
          : isDeduct
          ? '#StockDeduct, #IssueProducts, #InventoryReduction'
          : isAudit
          ? '#StockAudit, #CycleCount, #StoreOps'
          : isDiscrepancy
          ? '#Discrepancy, #Damage, #Quarantine'
          : isRelocation
          ? '#Relocation, #PromoDisplay, #Planogram'
          : '#ExpiryCheck, #QualityAssurance, #FIFO',
      };
    });
    setIsComposerOpen(true);
  };

  // Add preset chip text to note
  const appendPresetNote = (text) => {
    setComposerForm((prev) => ({
      ...prev,
      note: prev.note ? `${prev.note} ${text}` : text,
    }));
  };

  return (
    <div className="audit-page">
      {/* Toast Feedback */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            top: 72,
            right: 24,
            background: 'var(--navy)',
            color: '#ffffff',
            padding: '12px 20px',
            borderRadius: 12,
            boxShadow: '0 10px 30px rgba(0,0,0,0.3)',
            zIndex: 99999,
            fontWeight: 700,
            fontSize: 13.5,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            border: '1px solid rgba(var(--primary-rgb), 0.4)',
          }}
        >
          <span>✨</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Hero Header */}
      <PageHeader
        icon="tick"
        eyebrow={
          isKh
            ? '🌐 បណ្តាញសង្គមសវនកម្មផ្ទៃក្នុងក្រុមហ៊ុន · បើកជូនបុគ្គលិកគ្រប់រូប'
            : '🌐 Public Store Operations Feed · Always Visible to Everyone'
        }
        title={
          isKh
            ? 'របាយការណ៍សវនកម្ម & ការបំពេញស្តុកទំនិញលម្អិត (Audit & Refill Social Feed)'
            : 'Store Audit & Refill Social Feed'
        }
        desc={
          isKh
            ? 'បណ្តាញទំនាក់ទំនងផ្ទៃក្នុងសម្រាប់បុគ្គលិកគ្រប់ផ្នែក៖ បង្ហាញព័ត៌មានលម្អិតនៃកូដទីតាំងហាង ឃ្លាំងស្តុក លេខឡូត៍ កាលបរិច្ឆេទផុតកំណត់ រូបភាពភស្តុតាង និងចំនួនស្តុកមុន/ក្រោយ។'
            : 'Company-wide live operational timeline visible to all staff: Full location anatomy, linked Stock Room routes, batch/expiry tracking, before/after stock math, and photo proof verification.'
        }
        actions={
          <div className="audit-header-actions">
            {unreadInfo.count > 0 && (
              <button
                type="button"
                onClick={() => {
                  markAllAuditPostsAsRead(posts);
                  showToast(isKh ? 'បានសម្គាល់ការជូនដំណឹងទាំងអស់ថាបានអាន!' : 'All audit notifications marked as read!');
                }}
                style={{
                  padding: '6px 12px 6px 8px',
                  fontSize: 12,
                  fontWeight: 800,
                  background: 'rgba(239, 68, 68, 0.1)',
                  color: '#dc2626',
                  border: '1.5px solid rgba(239, 68, 68, 0.4)',
                  borderRadius: 999,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  cursor: 'pointer',
                  boxShadow: '0 2px 8px rgba(239, 68, 68, 0.15)',
                }}
                title={isKh ? 'ចុចដើម្បីសម្គាល់ថាបានអានទាំងអស់' : 'Click to mark all new notifications as read'}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minWidth: 22,
                    height: 22,
                    padding: unreadInfo.count > 9 ? '0 6px' : '0',
                    borderRadius: '999px',
                    background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                    color: '#ffffff',
                    fontSize: 11,
                    fontWeight: 900,
                    lineHeight: 1,
                    boxShadow: '0 2px 6px rgba(239, 68, 68, 0.45)',
                  }}
                >
                  {unreadInfo.count > 99 ? '99+' : unreadInfo.count}
                </span>
                <span>{isKh ? 'សកម្មភាពថ្មី · សម្គាល់ថាបានអាន' : 'New Activity · Mark Read'}</span>
              </button>
            )}
            <span
              className="badge"
              style={{
                padding: '7px 12px',
                fontSize: 12,
                fontWeight: 800,
                background: 'rgba(16, 185, 129, 0.12)',
                color: '#059669',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                borderRadius: 999,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
              title="This feed is always visible and accessible to every staff role"
            >
              <span>🌐</span>
              <span>{isKh ? 'បង្ហាញជូនគ្រប់គ្នា (Everyone)' : 'Visible to Everyone'}</span>
            </span>
            {canPostOrModify && (
              <button
                type="button"
                className="btn primary"
                onClick={() => setIsComposerOpen(true)}
                style={{ fontWeight: 800 }}
              >
                <span>➕</span>
                <span>{isKh ? 'កត់ត្រាសវនកម្មថ្មី' : 'Create Audit Post'}</span>
              </button>
            )}
            <button
              type="button"
              className="btn secondary"
              onClick={() => exportAuditFeedToExcel(posts)}
              title="Download structured Excel report with full location & batch details"
            >
              <span>📥</span>
              <span>{isKh ? 'ទាញយក Excel លម្អិត' : 'Export Detailed Excel'}</span>
            </button>
            <button
              type="button"
              className="btn ghost no-print"
              onClick={() => window.print()}
            >
              <span>🖨️</span>
              <span>{isKh ? 'បោះពុម្ព' : 'Print'}</span>
            </button>
          </div>
        }
      />

      {/* KPI Stats Bar */}
      <StatGrid>
        <StatCard
          label={isKh ? 'សកម្មភាពសរុបទាំងអស់' : 'Total Audit Activities'}
          value={metrics.totalPosts}
          hint={isKh ? `${metrics.todayPostsCount} សកម្មភាពថ្ងៃនេះ` : `${metrics.todayPostsCount} logged today`}
          tone="green"
          icon="target"
        />
        <StatCard
          label={isKh ? 'ការបំពេញស្តុក (Refills)' : 'Refill Actions (+)'}
          value={metrics.totalRefills}
          hint={isKh ? `+${metrics.unitsReplenishedToday} ឯកតាបានបញ្ចូល` : `+${metrics.unitsReplenishedToday} units replenished`}
          tone="blue"
          icon="cube"
        />
        <StatCard
          label={isKh ? 'ការរាប់ស្តុក (Stock Audits)' : 'Cycle Counts & Audits'}
          value={metrics.totalAudits}
          hint={isKh ? 'បានផ្ទៀងផ្ទាត់លើធ្នើ' : 'Physical shelf verifications'}
          tone="purple"
          icon="tick"
        />
        <StatCard
          label={isKh ? 'បញ្ហា / កាត់ស្តុក' : 'Discrepancies & Deductions'}
          value={metrics.totalDiscrepancies}
          hint={tabCounts.ATTENTION > 0 ? `${tabCounts.ATTENTION} pending resolution` : 'All verified'}
          tone={tabCounts.ATTENTION > 0 ? 'orange' : 'green'}
          icon="flash"
        />
      </StatGrid>

      {/* Main 2-Column Social Feed Layout */}
      <div className="audit-layout">
        {/* Left Column: Quick Launcher, Filter Center, and Feed Posts */}
        <div className="audit-feed-col">
          {/* Fast Quick-Log Composer Launcher */}
          <div className="social-composer-card">
            <div className="composer-top-row">
              <div
                className="composer-avatar"
                style={{
                  background:
                    user?.role === 'STORE_MANAGER'
                      ? '#f59e0b'
                      : user?.role === 'SHELF_STAFF'
                      ? '#10b981'
                      : user?.role === 'STOCK_CONTROLLER'
                      ? '#3b82f6'
                      : '#8b5cf6',
                }}
              >
                {(user?.fullName || user?.username || '?').charAt(0).toUpperCase()}
              </div>
              <button
                type="button"
                className="composer-prompt-btn"
                onClick={() => setIsComposerOpen(true)}
              >
                {isKh
                  ? `តើអ្នកបានបំពេញស្តុក កាត់ស្តុក ឬធ្វើសវនកម្មអ្វីខ្លះថ្ងៃនេះ ${user?.fullName || user?.username}? (ចុចទីនេះដើម្បីកត់ត្រា)`
                  : `What did you refill, deduct, or audit on the shelf today, ${user?.fullName || user?.username}? (Click to log detailed post)`}
              </button>
            </div>

            <div className="composer-quick-pills">
              <button
                type="button"
                className="composer-pill-btn"
                onClick={() => openComposerForType('REFILL')}
                title="Log shelf replenishment"
              >
                <span style={{ color: '#10b981', fontSize: 14 }}>🟢</span>
                <span>{isKh ? 'បំពេញស្តុក (Refill +)' : 'Log Refill (+)'}</span>
              </button>
              <button
                type="button"
                className="composer-pill-btn"
                onClick={() => openComposerForType('DEDUCT')}
                title="Log stock deduction or issue"
              >
                <span style={{ color: '#f97316', fontSize: 14 }}>📤</span>
                <span>{isKh ? 'កាត់ស្តុក (Deduct -)' : 'Log Deduct (-)'}</span>
              </button>
              <button
                type="button"
                className="composer-pill-btn"
                onClick={() => openComposerForType('STOCK_AUDIT')}
                title="Log physical shelf count"
              >
                <span style={{ color: '#3b82f6', fontSize: 14 }}></span>
                <span>{isKh ? 'រាប់ស្តុកជាក់ស្តែង' : 'Stock Count'}</span>
              </button>
              <button
                type="button"
                className="composer-pill-btn"
                onClick={() => openComposerForType('DISCREPANCY')}
                title="Report damaged stock or count difference"
              >
                <span style={{ color: '#ef4444', fontSize: 14 }}>⚠️</span>
                <span>{isKh ? 'រាយការណ៍ខូច / បាត់' : 'Report Issue / Damage'}</span>
              </button>
              <button
                type="button"
                className="composer-pill-btn"
                onClick={() => openComposerForType('EXPIRY_CHECK')}
                title="Verify expiration and price tags"
              >
                <span style={{ color: '#ec4899', fontSize: 14 }}>🏷️</span>
                <span>{isKh ? 'ពិនិត្យកាលបរិច្ឆេទ' : 'Expiry Check'}</span>
              </button>
            </div>
          </div>

          {/* Filter, Search & Quick-Toggles Hub */}
          <div className="feed-filter-bar">
            {/* Search Input Row with Camera Scanner */}
            <div className="feed-search-row">
              <div className="feed-search-input-wrap">
                <span className="feed-search-icon"></span>
                <input
                  type="text"
                  className="feed-search-input"
                  placeholder={
                    isKh
                      ? 'ស្វែងរកតាមឈ្មោះបុគ្គលិក, មុខទំនិញ, SKU, Barcode, លេខឡូត៍, កូដទីតាំងហាង ឬឃ្លាំងស្តុក...'
                      : 'Search by staff, product, SKU, barcode, batch/lot, store shelf, or stock room code...'
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    style={{
                      position: 'absolute',
                      right: 48,
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 14,
                      color: 'var(--text-muted)',
                    }}
                    title="Clear search"
                  >
                    ✕
                  </button>
                )}
                <button
                  type="button"
                  className="composer-scan-btn"
                  style={{ position: 'absolute', right: 8 }}
                  onClick={() => {
                    setScannerTarget('search');
                    setScannerOpen(true);
                  }}
                  title="Open camera to scan shelf QR or product barcode"
                >
                  <span>📷</span>
                  <span>{isKh ? 'ស្កេន' : 'Scan'}</span>
                </button>
              </div>

              {/* Active tag indicator */}
              {selectedTag && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span className="post-tag-pill">{selectedTag}</span>
                  <button
                    type="button"
                    className="btn tiny ghost"
                    onClick={() => setSelectedTag('')}
                    title="Remove tag filter"
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>

            {/* Quick Filter Toggles & Sorting */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div className="feed-filter-toggles">
                <button
                  type="button"
                  className={`filter-toggle-pill ${attentionOnly ? 'active' : ''}`}
                  onClick={() => setAttentionOnly(!attentionOnly)}
                >
                  <span>🚨</span>
                  <span>
                    {isKh ? 'ត្រូវការដោះស្រាយ' : 'Needs Attention'}
                    {tabCounts.ATTENTION > 0 ? ` (${tabCounts.ATTENTION})` : ''}
                  </span>
                  {unreadInfo.byType?.ATTENTION > 0 && (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minWidth: 18,
                        height: 18,
                        padding: unreadInfo.byType.ATTENTION > 9 ? '0 5px' : '0',
                        borderRadius: '999px',
                        background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                        color: '#ffffff',
                        fontSize: 10,
                        fontWeight: 800,
                        lineHeight: 1,
                        marginLeft: 4,
                        boxShadow: '0 2px 5px rgba(239, 68, 68, 0.45)',
                      }}
                    >
                      {unreadInfo.byType.ATTENTION}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  className={`filter-toggle-pill ${todayOnly ? 'active today' : ''}`}
                  onClick={() => setTodayOnly(!todayOnly)}
                >
                  <span>📅</span>
                  <span>{isKh ? 'ថ្ងៃនេះ' : 'Today Only'}</span>
                </button>

                <button
                  type="button"
                  className={`filter-toggle-pill ${photoOnly ? 'active photo' : ''}`}
                  onClick={() => setPhotoOnly(!photoOnly)}
                >
                  <span>📸</span>
                  <span>{isKh ? 'មានរូបភាពបញ្ជាក់' : 'With Photo Proof'}</span>
                </button>
              </div>

              <div className="sort-select-wrap">
                <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                  {isKh ? 'តម្រៀប៖' : 'Sort:'}
                </span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="sort-select"
                >
                  <option value="NEWEST">⏱️ {isKh ? 'ថ្មីបំផុត' : 'Newest First'}</option>
                  <option value="OLDEST">⏳ {isKh ? 'ចាស់បំផុត' : 'Oldest First'}</option>
                  <option value="QTY_CHANGE">📈 {isKh ? 'ចំនួនច្រើនបំផុត' : 'Highest Qty Change'}</option>
                  <option value="POPULAR">💬 {isKh ? 'ពេញនិយមបំផុត' : 'Most Discussed'}</option>
                </select>
              </div>
            </div>

            {/* Tab navigation row with live counts */}
            <div className="feed-tabs-row">
              {[
                { key: 'ALL', label: isKh ? 'ទាំងអស់' : 'All Activity', icon: '🌟', count: tabCounts.ALL, unread: unreadInfo.byType?.ALL || 0 },
                { key: 'REFILL', label: isKh ? 'បំពេញស្តុក (+)' : 'Refills (+)', icon: '📦', count: tabCounts.REFILL, unread: unreadInfo.byType?.REFILL || 0 },
                { key: 'DEDUCT', label: isKh ? 'កាត់ស្តុក (-)' : 'Deductions (-)', icon: '📤', count: tabCounts.DEDUCT, unread: unreadInfo.byType?.DEDUCT || 0 },
                { key: 'STOCK_AUDIT', label: isKh ? 'ការរាប់សវនកម្ម' : 'Stock Audits', icon: '', count: tabCounts.STOCK_AUDIT, unread: unreadInfo.byType?.STOCK_AUDIT || 0 },
                { key: 'DISCREPANCY', label: isKh ? 'ករណីខុសគ្នា' : 'Discrepancies', icon: '⚠️', count: tabCounts.DISCREPANCY, unread: unreadInfo.byType?.DISCREPANCY || 0 },
                { key: 'RELOCATION', label: isKh ? 'ប្តូរទីតាំង' : 'Relocations', icon: '🔄', count: tabCounts.RELOCATION, unread: unreadInfo.byType?.RELOCATION || 0 },
                { key: 'EXPIRY_CHECK', label: isKh ? 'កាលបរិច្ឆេទ' : 'Expiry Checks', icon: '🏷️', count: tabCounts.EXPIRY_CHECK, unread: unreadInfo.byType?.EXPIRY_CHECK || 0 },
                { key: 'MY_POSTS', label: isKh ? 'សកម្មភាពរបស់ខ្ញុំ' : 'My Posts', icon: '👤', count: tabCounts.MY_POSTS, unread: 0 },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`feed-tab-chip ${activeTab === tab.key ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.key)}
                  style={{ position: 'relative' }}
                >
                  <span>{tab.icon}</span>
                  <span>{tab.label}</span>
                  <span className="tab-count-badge">{tab.count}</span>
                  {tab.unread > 0 && (
                    <span
                      title={`${tab.unread} new notification${tab.unread === 1 ? '' : 's'}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        minWidth: 19,
                        height: 19,
                        padding: tab.unread > 9 ? '0 5px' : '0',
                        borderRadius: '999px',
                        background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                        color: '#ffffff',
                        fontSize: 10.5,
                        fontWeight: 800,
                        lineHeight: 1,
                        marginLeft: 2,
                        boxShadow: '0 2px 5px rgba(239, 68, 68, 0.45), 0 0 0 1.5px #ffffff',
                      }}
                    >
                      {tab.unread > 99 ? '99+' : tab.unread}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Feed Post List */}
          {filteredPosts.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '48px 24px',
                background: 'var(--card-bg)',
                borderRadius: 14,
                border: '1px solid var(--border)',
              }}
            >
              <span style={{ fontSize: 44 }}>📭</span>
              <h3 style={{ margin: '14px 0 6px', color: 'var(--navy)' }}>
                {isKh ? 'រកមិនឃើញសកម្មភាពដែលត្រូវគ្នាទេ' : 'No matching audit posts found'}
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: '0 0 16px' }}>
                {isKh
                  ? 'សូមសាកល្បងផ្លាស់ប្តូរពាក្យស្វែងរក ឬសម្អាតតម្រងដើម្បីមើលសកម្មភាពទាំងអស់។'
                  : 'Try clearing your filters or create a new audit post to start the conversation.'}
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                {(searchQuery || selectedTag || attentionOnly || todayOnly || photoOnly || activeTab !== 'ALL') && (
                  <button
                    type="button"
                    className="btn secondary"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedTag('');
                      setAttentionOnly(false);
                      setTodayOnly(false);
                      setPhotoOnly(false);
                      setActiveTab('ALL');
                    }}
                  >
                    {isKh ? 'សម្អាតតម្រងទាំងអស់' : 'Clear All Filters'}
                  </button>
                )}
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => setIsComposerOpen(true)}
                >
                  {isKh ? '➕ បង្កើតការកត់ត្រាថ្មី' : '➕ Create Post'}
                </button>
              </div>
            </div>
          ) : (
            filteredPosts.map((post) => {
              const isLiked = (post.likes || []).includes(user?.username);
              const commentsCount = (post.comments || []).length;
              const isCommentsOpen = expandedComments.has(post.id);
              const isAuthor = post.author?.username === user?.username;
              const isAdmin = isRoleAdmin(user?.role) || user?.role === 'STORE_MANAGER';
              const isPending = post.status === 'PENDING_REVIEW' || post.status === 'FLAGGED';
              const isUnread = unreadInfo.unreadIds.has(String(post.id));
              const proofPhoto = post.photoProof || post.photo || null;
              const productPhoto = post.productImage || '';
              const unreadNumber = isUnread
                ? unreadInfo.unreadPosts.findIndex((u) => String(u.id) === String(post.id)) + 1
                : 0;

              // Deduction detection
              const isDeduct =
                post.type === 'DEDUCT' ||
                Number(post.quantityChange) < 0 ||
                (post.note && post.note.includes('[Deduction/Issue:')) ||
                (Array.isArray(post.tags) && (post.tags.includes('#StockDeduct') || post.tags.includes('#InventoryReduction')));
              const qtyVal = Math.abs(Number(post.quantityChange || (post.quantityAfter - post.quantityBefore) || 0));
              const anatomy = post.locationAnatomy || {};
              const exactDateTime = post.createdAt
                ? new Date(post.createdAt).toLocaleString('en-GB', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';

              return (
                <article
                  key={post.id}
                  className="social-post-card"
                  onClick={() => {
                    if (isUnread) markAuditPostAsRead(post.id, posts);
                  }}
                  style={
                    isUnread
                      ? {
                          borderColor: 'rgba(239, 68, 68, 0.45)',
                          boxShadow: '0 4px 18px rgba(239, 68, 68, 0.08)',
                        }
                      : undefined
                  }
                >
                  {/* 1. Author & Shift Context Header */}
                  <div className="post-header">
                    <div className="post-author-group">
                      <div
                        className="post-avatar"
                        style={{
                          background: post.author?.avatarBg || '#10b981',
                          position: 'relative',
                        }}
                      >
                        {(post.author?.fullName || post.author?.username || '?').charAt(0).toUpperCase()}
                        {isUnread && (
                          <span
                            title="New Unread Notification"
                            style={{
                              position: 'absolute',
                              top: -5,
                              right: -5,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              minWidth: 20,
                              height: 20,
                              padding: unreadNumber > 9 ? '0 5px' : '0',
                              borderRadius: '999px',
                              background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                              color: '#ffffff',
                              fontSize: 11,
                              fontWeight: 900,
                              lineHeight: 1,
                              boxShadow: '0 2px 6px rgba(239, 68, 68, 0.5), 0 0 0 2px #ffffff',
                            }}
                          >
                            {unreadNumber || 1}
                          </span>
                        )}
                      </div>
                      <div className="post-author-info">
                        <div className="post-author-name-row" style={{ flexWrap: 'wrap', gap: 6 }}>
                          <span className="post-author-name">{post.author?.fullName || post.author?.username}</span>
                          {isUnread && (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                fontSize: 10.5,
                                fontWeight: 800,
                                padding: '2px 8px',
                                borderRadius: 999,
                                background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                                color: '#ffffff',
                                boxShadow: '0 2px 5px rgba(239, 68, 68, 0.35)',
                              }}
                            >
                              <span>NEW #{unreadNumber || 1}</span>
                            </span>
                          )}
                          {post.author?.username && (
                            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--mono)' }}>
                              @{post.author.username}
                            </span>
                          )}
                          <span className="post-role-badge">
                            {post.author?.role ? t(`role.${post.author.role}`) || post.author.role : 'Staff'}
                          </span>
                          {post.shift && (
                            <span
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                padding: '2px 8px',
                                borderRadius: 6,
                                background: 'var(--surface-sunken, rgba(148, 163, 184, 0.12))',
                                color: 'var(--text-muted)',
                                border: '1px solid var(--border)',
                              }}
                            >
                              {post.shift}
                            </span>
                          )}
                        </div>
                        <div className="post-time-sub" style={{ flexWrap: 'wrap', gap: 6 }}>
                          <span style={{ fontWeight: 700, color: 'var(--text)' }}>
                            {formatTimeAgo(post.createdAt)}
                          </span>
                          <span>·</span>
                          <span style={{ fontFamily: 'var(--mono)', fontSize: 11 }}>
                            🕒 {exactDateTime}
                          </span>
                          <span>·</span>
                          <span className="post-id-tag">#{post.id}</span>
                          {post.movementId && (
                            <>
                              <span>·</span>
                              <span
                                className="post-id-tag"
                                style={{ color: '#3b82f6', fontWeight: 700 }}
                                title="Inventory Ledger Movement ID"
                              >
                                🧾 {post.movementId}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="post-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        className="btn tiny secondary"
                        onClick={() => {
                          if (isUnread) markAuditPostAsRead(post.id, posts);
                          setSelectedDossierPost(post);
                        }}
                        style={{ fontSize: 11.5, fontWeight: 700, padding: '4px 10px' }}
                        title={isKh ? 'មើលព័ត៌មានសវនកម្មលម្អិតទាំងអស់' : 'Open Full Audit & Refill Dossier'}
                      >
                        📋 {isKh ? 'ព័ត៌មានលម្អិត' : 'Full Details'}
                      </button>
                      <button
                        type="button"
                        className="btn tiny ghost"
                        onClick={() => handleCopyId(post.id)}
                        title={isKh ? 'ចម្លងកូដសម្គាល់' : 'Copy Audit Reference ID'}
                      >
                        🔗
                      </button>

                      {(isAuthor || isAdmin) && (
                        <button
                          type="button"
                          className="btn tiny ghost danger"
                          onClick={async () => {
                            if ((await requestDeleteConfirmation(isKh ? 'តើអ្នកប្រាកដជាចង់លុបការកត់ត្រានេះទេ?' : 'Delete this audit report?'))) {
                              try {
                              if (post.backendId) await auditPostAPI.remove(post.backendId);
                              deleteAuditPost(post.id);
                              showToast(isKh ? 'បានលុបការកត់ត្រា' : 'Audit post deleted.');
                              } catch (error) { showToast(error.message || 'Could not delete the audit post.'); }
                            }
                          }}
                          title="Delete Post"
                        >
                          🗑️
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 2. Activity Type, Area & Verification Status Banner */}
                  <div className="post-action-banner" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span
                        className={`post-action-pill ${
                          isDeduct
                            ? 'flagged deduction'
                            : post.type === 'REFILL'
                            ? 'refill'
                            : post.type === 'STOCK_AUDIT'
                            ? 'audit'
                            : post.type === 'DISCREPANCY' || post.status === 'FLAGGED'
                            ? 'flagged'
                            : post.type === 'RELOCATION'
                            ? 'relocation'
                            : 'expiry'
                        }`}
                      >
                        <span>
                          {isDeduct
                            ? '📤'
                            : post.type === 'REFILL'
                            ? '📦'
                            : post.type === 'STOCK_AUDIT'
                            ? ''
                            : post.type === 'DISCREPANCY'
                            ? '⚠️'
                            : post.type === 'RELOCATION'
                            ? '🔄'
                            : '🏷️'}
                        </span>
                        <span>
                          {isDeduct
                            ? isKh ? `បានកាត់ស្តុក (-${qtyVal} ${post.unit})` : `Stock Deduction / Issue (-${qtyVal} ${post.unit})`
                            : post.type === 'REFILL'
                            ? isKh ? `បានបំពេញស្តុក (+${qtyVal} ${post.unit})` : `Refilled Shelf (+${qtyVal} ${post.unit})`
                            : post.type === 'STOCK_AUDIT'
                            ? isKh ? 'សវនកម្មរាប់ស្តុកជាក់ស្តែង' : 'Stock Cycle Count Audit'
                            : post.type === 'DISCREPANCY'
                            ? isKh ? `ខុសគ្នាចំនួន ${post.quantityChange} ${post.unit}` : `Discrepancy Logged (${post.quantityChange} ${post.unit})`
                            : post.type === 'RELOCATION'
                            ? isKh ? 'ប្តូរទីតាំងធ្នើ' : 'Shelf Relocation'
                            : isKh ? 'ផ្ទៀងផ្ទាត់កាលបរិច្ឆេទ' : 'Expiry & Label Audit'}
                        </span>
                      </span>

                      <span
                        style={{
                          fontSize: 11,
                          fontWeight: 800,
                          padding: '4px 10px',
                          borderRadius: 999,
                          background: post.area === 'STOCK_ROOM' ? 'rgba(245, 158, 11, 0.14)' : 'rgba(59, 130, 246, 0.12)',
                          color: post.area === 'STOCK_ROOM' ? '#d97706' : '#2563eb',
                          border: `1px solid ${post.area === 'STOCK_ROOM' ? 'rgba(245, 158, 11, 0.3)' : 'rgba(59, 130, 246, 0.25)'}`,
                        }}
                      >
                        {post.area === 'STOCK_ROOM'
                          ? isKh ? '📦 ឃ្លាំងស្តុក (Stock Room)' : '📦 Stock Room Reserve'
                          : isKh ? '🏪 ធ្នើហាងលក់ (Main Store)' : '🏪 Main Store Floor'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className={`post-status-pill ${
                          post.status === 'VERIFIED' || post.status === 'COMPLETED'
                            ? 'verified'
                            : post.status === 'FLAGGED'
                            ? 'flagged'
                            : 'pending'
                        }`}
                      >
                        {post.status === 'VERIFIED' || post.status === 'COMPLETED'
                          ? '✅ Verified'
                          : post.status === 'FLAGGED'
                          ? '⚠️ Flagged'
                          : '⏳ Review Pending'}
                      </span>
                    </div>
                  </div>

                  {/* 1-Click Action Banner for Flagged / Pending Posts */}
                  {isPending && (
                    <div className="post-attention-banner">
                      <div className="post-attention-info">
                        <span>⚠️</span>
                        <span>
                          {post.status === 'FLAGGED'
                            ? isKh ? 'ករណីខុសគ្នា ឬខូចខាតត្រូវការការផ្ទៀងផ្ទាត់' : 'Discrepancy / Damage reported: Inspection needed'
                            : isKh ? 'រង់ចាំការផ្ទៀងផ្ទាត់ពីអ្នកគ្រប់គ្រង' : 'Awaiting supervisor verification'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn-resolve"
                          onClick={() => handleResolveStatus(post.id)}
                          title="Verify and approve this report"
                        >
                          <span>✅</span>
                          <span>{isKh ? 'ផ្ទៀងផ្ទាត់ & ដោះស្រាយ' : 'Mark Resolved & Verified'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 3. Product, Batch & Stock Movement Highlight Box */}
                  <div className="post-item-highlight">
                    <div className="post-product-wrap">
                      {(proofPhoto || productPhoto) ? (
                        <div
                          style={{ position: 'relative', cursor: 'pointer', flexShrink: 0 }}
                          onClick={() =>
                            setLightboxPhoto({
                              photo: proofPhoto || productPhoto,
                              title: post.productName,
                              locationCode: post.locationCode,
                              stockRoomCode: post.stockRoomCode,
                              batchLot: post.batchLot,
                              expiryDate: post.expiryDate,
                              operator: post.author?.fullName || post.author?.username,
                              quantity: post.quantityChange,
                              quantityBefore: post.quantityBefore,
                              quantityAfter: post.quantityAfter,
                              unit: post.unit,
                              timestamp: post.createdAt,
                            })
                          }
                          title={isKh ? 'ចុចដើម្បីមើលរូបភាពពេញ' : 'Click to enlarge verification photo'}
                        >
                          <img
                            src={proofPhoto || productPhoto}
                            alt={post.productName}
                            className="post-product-img"
                            style={{ width: 68, height: 68, borderRadius: 12, objectFit: 'cover' }}
                          />
                          <span
                            style={{
                              position: 'absolute',
                              bottom: 3,
                              right: 3,
                              background: 'rgba(15, 23, 42, 0.82)',
                              color: '#fff',
                              fontSize: 9,
                              fontWeight: 800,
                              padding: '1px 5px',
                              borderRadius: 4,
                            }}
                          >
                              {proofPhoto ? 'Proof' : 'Product'}
                          </span>
                        </div>
                      ) : (
                        <div
                          className="post-product-img"
                          style={{
                            width: 68,
                            height: 68,
                            borderRadius: 12,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 24,
                            background: 'rgba(var(--primary-rgb), 0.1)',
                            flexShrink: 0,
                          }}
                        >
                          📦
                        </div>
                      )}

                      <div className="post-product-text" style={{ gap: 5 }}>
                        <span className="post-product-title" style={{ fontSize: 15 }}>
                          {post.productName}
                        </span>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontSize: 11,
                              fontFamily: 'var(--mono)',
                              fontWeight: 800,
                              padding: '2px 7px',
                              borderRadius: 5,
                              background: 'rgba(15, 23, 42, 0.06)',
                              color: 'var(--text)',
                            }}
                          >
                            SKU: {post.productSku || '—'}
                          </span>
                          {post.barcode && (
                            <span
                              style={{
                                fontSize: 11,
                                fontFamily: 'var(--mono)',
                                color: 'var(--text-muted)',
                                padding: '2px 7px',
                                borderRadius: 5,
                                border: '1px solid var(--border)',
                              }}
                            >
                              ║▌ {post.barcode}
                            </span>
                          )}
                          <span className="dash-section-badge" style={{ fontSize: 10.5 }}>
                            🗂️ {post.productCategory}
                          </span>
                          {post.brand && (
                            <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                              · ⭐ {post.brand}
                            </span>
                          )}
                        </div>

                        {/* Batch / Lot & Expiry Metadata Pills */}
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 2 }}>
                          {post.batchLot && (
                            <span
                              style={{
                                fontSize: 11,
                                fontFamily: 'var(--mono)',
                                fontWeight: 700,
                                color: '#0284c7',
                                background: 'rgba(2, 132, 199, 0.09)',
                                padding: '2px 8px',
                                borderRadius: 6,
                              }}
                            >
                              🏷️ Lot: {post.batchLot}
                            </span>
                          )}
                          {post.expiryDate && (
                            <span
                              style={{
                                fontSize: 11,
                                fontFamily: 'var(--mono)',
                                fontWeight: 700,
                                color: '#059669',
                                background: 'rgba(5, 150, 105, 0.09)',
                                padding: '2px 8px',
                                borderRadius: 6,
                              }}
                            >
                              📅 Exp: {post.expiryDate}
                            </span>
                          )}
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                            ⚖️ UOM: <strong>{post.unit || 'units'}</strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Delta Flow Pill (Before ➔ Added/Deducted ➔ Total) */}
                    <div className="post-delta-flow" style={{ flexShrink: 0 }}>
                      <span className="delta-before">
                        {isKh ? 'មុន:' : 'Before:'} <strong>{post.quantityBefore}</strong>
                      </span>
                      <span className="delta-arrow">➔</span>
                      <span className={`delta-change ${isDeduct ? 'negative' : ''}`}>
                        {isDeduct ? `-${qtyVal}` : `+${qtyVal}`} {post.unit}
                      </span>
                      <span className="delta-arrow">➔</span>
                      <span className="delta-total">
                        {isKh ? 'សរុបថ្មី:' : 'After:'} <strong>{post.quantityAfter} {post.unit}</strong>
                      </span>
                    </div>
                  </div>

                  {/* 4. Detailed Location Anatomy & Linked Stock Room Route Panel */}
                  <div
                    style={{
                      background: 'var(--surface-sunken, rgba(248, 250, 252, 0.8))',
                      border: '1px solid var(--border)',
                      borderRadius: 12,
                      padding: '12px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    {/* Top row: Main Store Location Code + Linked Stock Room Code + Open Planogram action */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span
                          className="post-location-tag"
                          style={{ cursor: 'pointer', fontSize: 12.5, padding: '4px 10px' }}
                          onClick={() => handleCopyId(post.locationCode)}
                          title="Click to copy location code"
                        >
                          <span>📍</span>
                          <span style={{ fontWeight: 800, fontFamily: 'var(--mono)' }}>{post.locationCode}</span>
                        </span>

                        {post.stockRoomCode && (
                          <>
                            <span style={{ color: 'var(--text-muted)', fontWeight: 700, fontSize: 12 }}>⇄</span>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                fontSize: 12,
                                fontWeight: 700,
                                fontFamily: 'var(--mono)',
                                padding: '4px 10px',
                                borderRadius: 8,
                                background: 'rgba(245, 158, 11, 0.12)',
                                color: '#d97706',
                                border: '1px solid rgba(245, 158, 11, 0.3)',
                                cursor: 'pointer',
                              }}
                              onClick={() => handleCopyId(post.stockRoomCode)}
                              title="Linked Stock Room Reserve Location Code (click to copy)"
                            >
                              <span>📦</span>
                              <span>{isKh ? 'ឃ្លាំងស្តុក៖' : 'Stock Room:'} {post.stockRoomCode}</span>
                            </span>
                          </>
                        )}
                      </div>

                      {onNavigateTab && (
                        <button
                          type="button"
                          className="btn tiny ghost"
                          style={{ fontSize: 11, fontWeight: 700, padding: '3px 9px' }}
                          onClick={() => {
                            if (setActiveLocationCode) setActiveLocationCode(post.locationCode);
                            onNavigateTab('locations');
                          }}
                          title="Inspect this shelf slot on the store planogram"
                        >
                          🗺️ {isKh ? 'មើលក្នុងប្លង់ហាង' : 'View Slot in Planogram →'}
                        </button>
                      )}
                    </div>

                    {/* 6-Column Coordinate Breakdown Grid */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(105px, 1fr))',
                        gap: 8,
                        paddingTop: 4,
                        borderTop: '1px dashed var(--border)',
                      }}
                    >
                      <div style={{ fontSize: 11 }}>
                        <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10, fontWeight: 600 }}>
                          {isKh ? 'តំបន់ / ផ្នែក (Zone)' : 'Zone / Dept'}
                        </span>
                        <strong style={{ color: 'var(--text)', fontSize: 11.5 }}>{post.zone || anatomy.zone || post.productCategory}</strong>
                      </div>
                      <div style={{ fontSize: 11 }}>
                        <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10, fontWeight: 600 }}>
                          {isKh ? 'ផ្លូវដើរ (Aisle/Round)' : 'Aisle / Round'}
                        </span>
                        <strong style={{ color: 'var(--text)', fontFamily: 'var(--mono)', fontSize: 11.5 }}>{post.aisle || anatomy.aisle || 'R01'}</strong>
                      </div>
                      <div style={{ fontSize: 11 }}>
                        <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10, fontWeight: 600 }}>
                          {isKh ? 'ជ្រុង (Side)' : 'Side'}
                        </span>
                        <strong style={{ color: 'var(--text)', fontSize: 11.5 }}>{post.side || anatomy.side || 'South (S)'}</strong>
                      </div>
                      <div style={{ fontSize: 11 }}>
                        <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10, fontWeight: 600 }}>
                          {isKh ? 'ទូធ្នើ (Bay/Gondola)' : 'Bay / Gondola'}
                        </span>
                        <strong style={{ color: 'var(--text)', fontFamily: 'var(--mono)', fontSize: 11.5 }}>{post.bay || anatomy.bay || 'B01'}</strong>
                      </div>
                      <div style={{ fontSize: 11 }}>
                        <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10, fontWeight: 600 }}>
                          {isKh ? 'ជាន់ធ្នើ (Shelf/Tier)' : 'Shelf / Tier'}
                        </span>
                        <strong style={{ color: 'var(--text)', fontFamily: 'var(--mono)', fontSize: 11.5 }}>{post.shelf || anatomy.shelf || 'C01'}</strong>
                      </div>
                      <div style={{ fontSize: 11 }}>
                        <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10, fontWeight: 600 }}>
                          {isKh ? 'ប្រឡោះ (Position)' : 'Slot Position'}
                        </span>
                        <strong style={{ color: 'var(--text)', fontFamily: 'var(--mono)', fontSize: 11.5 }}>{post.position || anatomy.position || 'P01'}</strong>
                      </div>
                    </div>

                    {/* Transfer Route & Operation Reason Footer */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 8,
                        fontSize: 11.5,
                        paddingTop: 6,
                        borderTop: '1px dashed var(--border)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <span>
                        🚚 <strong>{isKh ? 'ចលនាស្តុក៖' : 'Stock Route:'}</strong>{' '}
                        <span style={{ color: 'var(--text)' }}>
                          {post.sourceLocation || 'Stock Room Reserve'} ➔ {post.targetDestination || post.locationCode}
                        </span>
                      </span>
                      {post.reason && (
                        <span>
                          📋 <strong>{isKh ? 'មូលហេតុ៖' : 'Reason:'}</strong>{' '}
                          <span style={{ color: 'var(--text)' }}>{post.reason}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 5. SOP Compliance Checklist Bar */}
                  {Array.isArray(post.sopChecklist) && post.sopChecklist.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-muted)' }}>
                        🛡️ {isKh ? 'ការត្រួតពិនិត្យ SOP៖' : 'SOP Checks:'}
                      </span>
                      {post.sopChecklist.map((chk, idx) => (
                        <span
                          key={idx}
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: '2px 8px',
                            borderRadius: 6,
                            background: 'rgba(16, 185, 129, 0.1)',
                            color: '#059669',
                            border: '1px solid rgba(16, 185, 129, 0.25)',
                          }}
                        >
                          ✓ {chk}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* 6. Auditor Note / Field Observations */}
                  {post.note && <div className="post-note-body">{post.note}</div>}

                  {/* 7. Proof badge & Tags */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      {post.proofBadge && (
                        <span className="post-proof-badge">{post.proofBadge}</span>
                      )}
                      {proofPhoto && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxPhoto({
                              photo: proofPhoto,
                              title: post.productName,
                              locationCode: post.locationCode,
                              stockRoomCode: post.stockRoomCode,
                              batchLot: post.batchLot,
                              expiryDate: post.expiryDate,
                              operator: post.author?.fullName || post.author?.username,
                              quantity: post.quantityChange,
                              quantityBefore: post.quantityBefore,
                              quantityAfter: post.quantityAfter,
                              unit: post.unit,
                              timestamp: post.createdAt,
                            })
                          }
                          className="post-proof-badge"
                          style={{
                            cursor: 'pointer',
                            backgroundColor: 'rgba(var(--primary-rgb), 0.15)',
                            borderColor: 'rgba(var(--primary-rgb), 0.4)',
                            color: 'var(--primary)',
                            fontWeight: 700,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          <span>📸</span>
                          <span>{isKh ? 'មើលរូបភាពភស្តុតាងពេញ' : 'Inspect Proof Photo'}</span>
                        </button>
                      )}
                    </div>

                    {post.tags && post.tags.length > 0 && (
                      <div className="post-tags-row">
                        {post.tags.map((tag) => (
                          <span
                            key={tag}
                            className="post-tag-pill"
                            onClick={() => setSelectedTag(tag)}
                            title={`Filter by ${tag}`}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 8. Social Action Bar */}
                  <div className="post-social-bar">
                    <div className="post-social-left">
                      <button
                        type="button"
                        className={`social-action-btn ${isLiked ? 'liked' : ''}`}
                        onClick={() => handleLike(post.id)}
                      >
                        <span>{isLiked ? '❤️' : '🤍'}</span>
                        <span>
                          {(post.likes || []).length > 0
                            ? `${(post.likes || []).length} ${isKh ? 'ចូលចិត្ត' : 'Likes'}`
                            : isKh ? 'ចូលចិត្ត' : 'Like'}
                        </span>
                      </button>

                      <button
                        type="button"
                        className={`social-action-btn ${isCommentsOpen ? 'comment-active' : ''}`}
                        onClick={() => toggleComments(post.id)}
                      >
                        <span>💬</span>
                        <span>
                          {commentsCount > 0
                            ? `${commentsCount} ${isKh ? 'មតិ' : 'Comments'}`
                            : isKh ? 'បញ្ចេញមតិ' : 'Comment'}
                        </span>
                      </button>

                      {/* Quick Reactions */}
                      <div className="quick-react-group">
                        <button
                          type="button"
                          className="quick-react-btn"
                          onClick={() => handleQuickReaction(post.id, '👍 Verified accurate')}
                          title="Quick react: Verified"
                        >
                          👍
                        </button>
                        <button
                          type="button"
                          className="quick-react-btn"
                          onClick={() => handleQuickReaction(post.id, '👏 Great job, shelf looks neat!')}
                          title="Quick react: Great job"
                        >
                          👏
                        </button>
                        <button
                          type="button"
                          className="quick-react-btn"
                          onClick={() => handleQuickReaction(post.id, '📦 Warehouse count updated')}
                          title="Quick react: Ledger updated"
                        >
                          📦
                        </button>
                      </div>
                    </div>

                    {/* Who liked text snippet */}
                    {(post.likes || []).length > 0 && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        👍 {isKh ? 'ចូលចិត្តដោយ:' : 'Liked by'}{' '}
                        <strong>
                          {post.likes.slice(0, 2).join(', ')}
                          {post.likes.length > 2 ? ` +${post.likes.length - 2} more` : ''}
                        </strong>
                      </div>
                    )}
                  </div>

                  {/* 9. Inline Comments Thread */}
                  {isCommentsOpen && (
                    <div className="post-comments-container">
                      {(post.comments || []).length > 0 ? (
                        post.comments.map((c) => (
                          <div key={c.id} className="post-comment-item">
                            <div
                              className="dash-feed-avatar"
                              style={{
                                width: 30,
                                height: 30,
                                fontSize: 11,
                                background: c.isSystem ? '#f59e0b' : '#3b82f6',
                                flexShrink: 0,
                              }}
                            >
                              {(c.author?.fullName || c.author?.username || '?').charAt(0).toUpperCase()}
                            </div>
                            <div className="comment-bubble" style={{ borderLeft: c.isSystem ? '3px solid #f59e0b' : 'none' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                                <span className="comment-author-name">
                                  {c.author?.fullName || c.author?.username}
                                  {c.isSystem && (
                                    <span style={{ marginLeft: 6, fontSize: 9.5, color: '#f59e0b', fontWeight: 800 }}>
                                      [AUDIT TRAIL]
                                    </span>
                                  )}
                                </span>
                                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                                  {formatTimeAgo(c.createdAt)}
                                </span>
                              </div>
                              <span className="comment-text">{c.text}</span>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic', padding: '4px 0' }}>
                          {isKh ? 'មិនទាន់មានមតិយោបល់ទេ។ សូមក្លាយជាអ្នកដំបូង!' : 'No comments yet. Start the conversation!'}
                        </div>
                      )}

                      {/* Comment Input Box */}
                      <div className="comment-input-row">
                        <input
                          type="text"
                          className="comment-input-field"
                          placeholder={
                            isKh
                              ? 'សរសេរមតិយោបល់ ឬកំណត់ចំណាំផ្ទៀងផ្ទាត់...'
                              : 'Write an internal note or verification reply...'
                          }
                          value={commentInputs[post.id] || ''}
                          onChange={(e) =>
                            setCommentInputs({ ...commentInputs, [post.id]: e.target.value })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddComment(post.id);
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="btn tiny primary"
                          onClick={() => handleAddComment(post.id)}
                        >
                          {isKh ? 'ផ្ញើ' : 'Reply'}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        {/* Right Sidebar Column: Attention Queue, Leaderboard, Trending Tags & SOP */}
        <div className="audit-sidebar-col">
          {/* Attention Queue Widget (Open Discrepancies) */}
          {attentionPosts.length > 0 && (
            <div className="audit-side-card" style={{ borderColor: 'rgba(239, 68, 68, 0.35)', background: 'rgba(239, 68, 68, 0.03)' }}>
              <div className="audit-side-title" style={{ color: '#dc2626' }}>
                <span>🚨</span>
                <span>{isKh ? 'បញ្ហាត្រូវការដោះស្រាយ' : 'Open Attention Queue'}</span>
                <span className="tab-count-badge" style={{ background: '#ef4444', color: '#fff' }}>
                  {attentionPosts.length}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                {isKh
                  ? 'មុខទំនិញមានករណីខុសគ្នា ឬខូចខាតដែលត្រូវត្រួតពិនិត្យ'
                  : 'Items flagged for damage or inventory count variance'}
              </p>

              <div className="attention-queue-list">
                {attentionPosts.slice(0, 4).map((item) => (
                  <div
                    key={item.id}
                    className="attention-queue-item"
                    onClick={() => {
                      setSearchQuery(item.id);
                    }}
                    title="Click to view post"
                  >
                    <div>
                      <div className="attention-queue-text">{item.productName}</div>
                      <div className="attention-queue-sub">
                        📍 {item.locationCode} · {item.quantityChange} {item.unit}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn tiny primary"
                      style={{ padding: '3px 8px', fontSize: 11 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleResolveStatus(item.id);
                      }}
                    >
                      {isKh ? 'ដោះស្រាយ' : 'Resolve'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Operations Leaderboard */}
          <div className="audit-side-card">
            <div className="audit-side-title">
              <span>🏆</span>
              <span>{isKh ? 'តារាងពិន្ទុបុគ្គលិកឆ្នើម' : 'Ops Leaderboard'}</span>
            </div>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
              {isKh
                ? 'ពិន្ទុទទួលបានពីការបំពេញស្តុក (+15), សវនកម្ម (+10), និង Like (+2)'
                : 'Points from Refills (+15), Audits (+10), and Likes (+2)'}
            </p>

            <div className="dash-leaderboard">
              {metrics.leaderboard.slice(0, 5).map((u, idx) => (
                <div key={u.name} className="dash-leaderboard-item">
                  <div className="dash-leader-user">
                    <span
                      className={`dash-rank-badge ${
                        idx === 0 ? 'top-1' : idx === 1 ? 'top-2' : idx === 2 ? 'top-3' : ''
                      }`}
                    >
                      {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                    </span>
                    <div
                      className="dash-feed-avatar"
                      style={{ background: u.avatarBg, width: 28, height: 28, fontSize: 12 }}
                    >
                      {u.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <strong style={{ fontSize: 13, color: 'var(--navy)' }}>{u.name}</strong>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {u.refills} refills · {u.audits} audits
                      </div>
                    </div>
                  </div>
                  <div className="dash-leader-score">
                    {u.points} <span style={{ fontSize: 10, fontWeight: 600 }}>pts</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Trending Tags */}
          <div className="audit-side-card">
            <div className="audit-side-title">
              <span>🏷️</span>
              <span>{isKh ? 'ស្លាកពេញនិយម (Trending Tags)' : 'Trending Store Tags'}</span>
            </div>
            <div className="audit-tags-cloud">
              {[
                '#Refill',
                '#StockDeduct',
                '#FIFO',
                '#StockAudit',
                '#Beverage',
                '#StockRoomLinked',
                '#Discrepancy',
                '#FreshProduce',
                '#ColdChain',
                '#Planogram',
              ].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={`audit-cloud-tag ${selectedTag === tag ? 'active' : ''}`}
                  onClick={() => setSelectedTag(selectedTag === tag ? '' : tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* SOP Store Rules */}
          <div className="audit-side-card" style={{ background: 'rgba(var(--accent-rgb), 0.05)', borderColor: 'rgba(var(--accent-rgb), 0.25)' }}>
            <div className="audit-side-title" style={{ color: '#d97706' }}>
              <span>📋</span>
              <span>{isKh ? 'ការណែនាំសវនកម្មស្តុក (Audit SOP)' : 'Store Audit Guidelines'}</span>
            </div>
            <div style={{ fontSize: 12.5, lineHeight: 1.6, color: 'var(--text)' }}>
              <p style={{ margin: '0 0 8px' }}>
                <strong>1. First-In, First-Out (FIFO):</strong> Rotate older inventory forward when restocking.
              </p>
              <p style={{ margin: '0 0 8px' }}>
                <strong>2. Discrepancy Protocol:</strong> Flag damaged cartons immediately so Store Manager can record write-off claim.
              </p>
              <p style={{ margin: 0 }}>
                <strong>3. Real-Time Verification:</strong> Log refills and deductions directly from shelf with photo proof.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Streamlined Post Composer Modal */}
      {isComposerOpen && (
        <div className="modal-overlay audit-modal-overlay" onClick={() => setIsComposerOpen(false)}>
          <div className="modal-dialog audit-modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 680 }}>
            <div className="modal-header">
              <div className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>📢</span>
                <span>{isKh ? 'កត់ត្រាសវនកម្ម & បំពេញស្តុកលម្អិត' : 'Log Detailed Shelf Audit or Refill'}</span>
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={() => setIsComposerOpen(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handlePublishPost}>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14, maxHeight: '75vh', overflowY: 'auto' }}>
                {/* 1. Activity Type Selector */}
                <div>
                  <div className="composer-field-header">
                    <span className="composer-field-label">
                      <span>🏷️</span>
                      <span>{isKh ? 'ប្រភេទសកម្មភាព' : 'Activity Type'} *</span>
                    </span>
                  </div>
                  <div className="type-select-row" style={{ flexWrap: 'wrap' }}>
                    {[
                      { key: 'REFILL', label: '📦 Refill (+)', color: '#10b981' },
                      { key: 'DEDUCT', label: '📤 Deduct (-)', color: '#f97316' },
                      { key: 'STOCK_AUDIT', label: ' Cycle Count', color: '#3b82f6' },
                      { key: 'DISCREPANCY', label: '⚠️ Discrepancy', color: '#ef4444' },
                      { key: 'RELOCATION', label: '🔄 Relocation', color: '#8b5cf6' },
                      { key: 'EXPIRY_CHECK', label: '🏷️ Expiry Check', color: '#ec4899' },
                    ].map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        className={`type-select-btn ${composerForm.type === t.key ? 'active' : ''}`}
                        onClick={() =>
                          setComposerForm({
                            ...composerForm,
                            type: t.key,
                            status: t.key === 'DISCREPANCY' ? 'FLAGGED' : 'VERIFIED',
                            quantityChange:
                              t.key === 'DEDUCT' || t.key === 'DISCREPANCY'
                                ? -Math.abs(composerForm.quantityChange || 2)
                                : Math.abs(composerForm.quantityChange || 12),
                          })
                        }
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Product Autocomplete Selector */}
                <div ref={productDropdownRef} style={{ position: 'relative' }}>
                  <div className="composer-field-header">
                    <span className="composer-field-label">
                      <span>📦</span>
                      <span>{isKh ? 'ជ្រើសរើសទំនិញ (Product SKU / Name)' : 'Product (SKU or Name)'} *</span>
                    </span>
                    <button
                      type="button"
                      className="composer-scan-btn"
                      onClick={() => {
                        setScannerTarget('composer_product');
                        setScannerOpen(true);
                      }}
                      title="Scan product barcode with camera"
                    >
                      <span>📷</span>
                      <span>{isKh ? 'ស្កេន Barcode' : 'Scan Barcode'}</span>
                    </button>
                  </div>

                  <div className="composer-input-wrap">
                    <input
                      type="text"
                      required
                      value={composerForm.productName ? `${composerForm.productName} (${composerForm.productSku})` : composerForm.productSku}
                      onChange={(e) => {
                        const val = e.target.value;
                        setComposerForm((prev) => ({
                          ...prev,
                          productSku: val,
                          productName: val,
                        }));
                        setShowProductDropdown(true);
                      }}
                      onFocus={() => setShowProductDropdown(true)}
                      placeholder={isKh ? 'វាយឈ្មោះ ឬ SKU ទំនិញ...' : 'Type product SKU or name to search catalog...'}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />

                    {/* Autocomplete Dropdown */}
                    {showProductDropdown && productSuggestions.length > 0 && (
                      <div className="composer-autocomplete-box">
                        {productSuggestions.map((p) => (
                          <div
                            key={p.sku}
                            className="composer-autocomplete-item"
                            onClick={() => selectProduct(p)}
                          >
                            {p.image ? (
                              <img src={p.image} alt="" className="composer-autocomplete-img" />
                            ) : (
                              <div className="composer-autocomplete-img" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                📦
                              </div>
                            )}
                            <div className="composer-autocomplete-text">
                              <div className="composer-autocomplete-title">{p.name}</div>
                              <div className="composer-autocomplete-sub">
                                <span style={{ fontFamily: 'var(--mono)', fontWeight: 700 }}>SKU: {p.sku}</span>
                                <span>·</span>
                                <span>{p.category}</span>
                                {p.locationCode && (
                                  <>
                                    <span>·</span>
                                    <span>📍 {p.locationCode}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. Shelf Location Autocomplete Selector, Linked Stock Room & Category */}
                <div className="audit-form-grid">
                  <div ref={locationDropdownRef} style={{ position: 'relative' }}>
                    <div className="composer-field-header">
                      <span className="composer-field-label">
                        <span>📍</span>
                        <span>{isKh ? 'កូដទីតាំងធ្នើហាង' : 'Store Shelf Code'} *</span>
                      </span>
                      <button
                        type="button"
                        className="composer-scan-btn"
                        onClick={() => {
                          setScannerTarget('composer_location');
                          setScannerOpen(true);
                        }}
                        title="Scan shelf QR code tag"
                      >
                        <span>📷</span>
                        <span>{isKh ? 'ស្កេន QR' : 'Scan QR'}</span>
                      </button>
                    </div>

                    <div className="composer-input-wrap">
                      <input
                        type="text"
                        required
                        value={composerForm.locationCode}
                        onChange={(e) => {
                          setComposerForm({
                            ...composerForm,
                            locationCode: e.target.value,
                            locationName: `Shelf ${e.target.value}`,
                          });
                          setShowLocationDropdown(true);
                        }}
                        onFocus={() => setShowLocationDropdown(true)}
                        placeholder="e.g. GRC-R01-S-B02-C01-P03"
                        style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                      />

                      {showLocationDropdown && locationSuggestions.length > 0 && (
                        <div className="composer-autocomplete-box">
                          {locationSuggestions.map((l) => (
                            <div
                              key={l.code}
                              className="composer-autocomplete-item"
                              onClick={() => selectLocation(l)}
                            >
                              <span style={{ fontSize: 16 }}>📍</span>
                              <div className="composer-autocomplete-text">
                                <div className="composer-autocomplete-title" style={{ fontFamily: 'var(--mono)' }}>
                                  {l.code}
                                </div>
                                <div className="composer-autocomplete-sub">{l.name}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="composer-field-header">
                      <span className="composer-field-label">
                        <span>📦</span>
                        <span>{isKh ? 'កូដឃ្លាំងស្តុកភ្ជាប់' : 'Linked Stock Room'}</span>
                      </span>
                    </div>
                    <input
                      type="text"
                      value={composerForm.stockRoomCode}
                      onChange={(e) =>
                        setComposerForm({ ...composerForm, stockRoomCode: e.target.value })
                      }
                      placeholder="e.g. R1-G1-S1"
                      style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>

                  <div>
                    <div className="composer-field-header">
                      <span className="composer-field-label">
                        <span>🗂️</span>
                        <span>{isKh ? 'ផ្នែកទំនិញ' : 'Department'}</span>
                      </span>
                    </div>
                    <select
                      value={composerForm.productCategory}
                      onChange={(e) =>
                        setComposerForm({ ...composerForm, productCategory: e.target.value })
                      }
                      style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    >
                      <option value="Grocery">Grocery / គ្រឿងទេស</option>
                      <option value="Perishable">Perishable / ទំនិញស្រស់</option>
                      <option value="Daily & Dairy">Daily & Dairy / ទឹកដោះគោ</option>
                      <option value="Beverages">Beverages / ភេសជ្ជៈ</option>
                      <option value="Non-Food">Non-Food / មិនមែនអាហារ</option>
                      <option value="Special Promotion">Special Promotion</option>
                    </select>
                  </div>
                </div>

                {/* 3B. Batch / Lot, Expiry Date & Operation Reason */}
                <div className="audit-form-grid">
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      🏷️ {isKh ? 'លេខឡូត៍ (Batch / Lot)' : 'Batch / Lot #'}
                    </label>
                    <input
                      type="text"
                      value={composerForm.batchLot}
                      onChange={(e) =>
                        setComposerForm({ ...composerForm, batchLot: e.target.value })
                      }
                      placeholder="LOT-2026-10A"
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      📅 {isKh ? 'ថ្ងៃផុតកំណត់ (Expiry)' : 'Expiry Date'}
                    </label>
                    <input
                      type="date"
                      value={composerForm.expiryDate}
                      onChange={(e) =>
                        setComposerForm({ ...composerForm, expiryDate: e.target.value })
                      }
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      📋 {isKh ? 'មូលហេតុប្រតិបត្តិការ' : 'Operation Reason'}
                    </label>
                    <input
                      type="text"
                      value={composerForm.reason}
                      onChange={(e) =>
                        setComposerForm({ ...composerForm, reason: e.target.value })
                      }
                      placeholder="e.g. Scheduled Floor Shelf Replenishment"
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>
                </div>

                {/* 4. Smart Quantities Helper (Before + Added = Total) */}
                <div className="audit-form-grid audit-form-grid-four">
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      {isKh ? 'ចំនួនមុន' : 'Qty Before'}
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={composerForm.quantityBefore}
                      onChange={(e) => {
                        const before = parseInt(e.target.value, 10) || 0;
                        const change = composerForm.quantityChange;
                        setComposerForm({
                          ...composerForm,
                          quantityBefore: before,
                          quantityAfter: Math.max(0, before + change),
                        });
                      }}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      {isKh ? 'ចំនួនបញ្ចូល (+/-)' : 'Qty Added / Δ'}
                    </label>
                    <input
                      type="number"
                      value={composerForm.quantityChange}
                      onChange={(e) => {
                        const change = parseInt(e.target.value, 10) || 0;
                        const before = composerForm.quantityBefore;
                        setComposerForm({
                          ...composerForm,
                          quantityChange: change,
                          quantityAfter: Math.max(0, before + change),
                        });
                      }}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      {isKh ? 'ចំនួនសរុបថ្មី' : 'New Total Qty'} *
                    </label>
                    <input
                      type="number"
                      min="0"
                      required
                      value={composerForm.quantityAfter}
                      onChange={(e) => {
                        const after = parseInt(e.target.value, 10) || 0;
                        const before = composerForm.quantityBefore;
                        setComposerForm({
                          ...composerForm,
                          quantityAfter: after,
                          quantityChange: after - before,
                        });
                      }}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      {isKh ? 'ឯកតា' : 'Unit'}
                    </label>
                    <input
                      type="text"
                      value={composerForm.unit}
                      onChange={(e) =>
                        setComposerForm({ ...composerForm, unit: e.target.value })
                      }
                      placeholder="cans / packs"
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    />
                  </div>
                </div>

                {/* 5. Proof Badge & Status */}
                <div className="audit-form-grid audit-form-grid-two">
                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      {isKh ? 'ប្រភេទការផ្ទៀងផ្ទាត់' : 'Verification Proof Type'}
                    </label>
                    <select
                      value={composerForm.proofBadge}
                      onChange={(e) =>
                        setComposerForm({ ...composerForm, proofBadge: e.target.value })
                      }
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    >
                      <option value="📸 Shelf Facing Photo Verified">📸 Shelf Facing Photo Verified</option>
                      <option value="📤 Verified Stock Deduction">📤 Verified Stock Deduction</option>
                      <option value="🏷️ QR Barcode Shelf Affixed">🏷️ QR Barcode Shelf Affixed</option>
                      <option value="🍎 Fresh Produce Inspected">🍎 Fresh Produce Inspected</option>
                      <option value="✅ Quality & Expiry Verified">✅ Quality & Expiry Verified</option>
                      <option value="⚠️ Discrepancy Logged">⚠️ Discrepancy Logged</option>
                    </select>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                      {isKh ? 'ស្ថានភាព' : 'Status'}
                    </label>
                    <select
                      value={composerForm.status}
                      onChange={(e) =>
                        setComposerForm({ ...composerForm, status: e.target.value })
                      }
                      style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                    >
                      <option value="VERIFIED">✅ Verified (ត្រឹមត្រូវ)</option>
                      <option value="PENDING_REVIEW">⏳ Pending Review (រង់ចាំពិនិត្យ)</option>
                      <option value="FLAGGED">⚠️ Flagged (មានបញ្ហា)</option>
                    </select>
                  </div>
                </div>

                {/* 6. Photo Proof Upload Preview */}
                <div className="composer-photo-uploader">
                  {composerForm.productImage ? (
                    <img
                      src={composerForm.productImage}
                      alt="Proof"
                      className="composer-photo-preview"
                    />
                  ) : (
                    <div
                      className="composer-photo-preview"
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20 }}
                    >
                      📷
                    </div>
                  )}

                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                      {isKh ? 'រូបភាពបញ្ជាក់ការផ្ទៀងផ្ទាត់' : 'Attach Verification Photo'}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {isKh ? 'ថតរូបធ្នើជាក់ស្តែង ឬជ្រើសរើសរូបភាពពីម៉ាស៊ីន' : 'Snap shelf facing photo or upload proof'}
                    </div>
                  </div>

                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handlePhotoUpload}
                  />

                  <button
                    type="button"
                    className="btn tiny secondary"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <span>📷</span>
                    <span>{isKh ? 'ជ្រើសរើសរូប' : 'Choose Photo'}</span>
                  </button>
                </div>

                {/* 7. Note / Description with Preset Chips */}
                <div>
                  <div className="composer-field-header">
                    <span className="composer-field-label">
                      <span>📝</span>
                      <span>{isKh ? 'កំណត់ចំណាំសវនកម្ម' : 'Audit Note / Observations'} *</span>
                    </span>
                  </div>
                  <textarea
                    rows="2"
                    required
                    value={composerForm.note}
                    onChange={(e) =>
                      setComposerForm({ ...composerForm, note: e.target.value })
                    }
                    placeholder="e.g. Restocked 24 cans. Organized FIFO, expiration confirmed valid."
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                  />

                  {/* Preset 1-Click Note Chips */}
                  <div className="composer-note-chips">
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                      {isKh ? 'កំណត់ចំណាំរហ័ស៖' : 'Quick Presets:'}
                    </span>
                    <button
                      type="button"
                      className="note-preset-chip"
                      onClick={() => appendPresetNote('FIFO standard rotated & aligned.')}
                    >
                      🔄 FIFO Rotated
                    </button>
                    <button
                      type="button"
                      className="note-preset-chip"
                      onClick={() => appendPresetNote('Shelf surface wiped & front face neat.')}
                    >
                      ✨ Shelf Wiped
                    </button>
                    <button
                      type="button"
                      className="note-preset-chip"
                      onClick={() => appendPresetNote('Restocked from Backroom pallet.')}
                    >
                      📦 From Backroom
                    </button>
                    <button
                      type="button"
                      className="note-preset-chip"
                      onClick={() => appendPresetNote('Damaged cartons quarantined.')}
                    >
                      ⚠️ Quarantined
                    </button>
                    <button
                      type="button"
                      className="note-preset-chip"
                      onClick={() => appendPresetNote('Expiration dates verified valid.')}
                    >
                      📅 Expiry OK
                    </button>
                  </div>
                </div>

                {/* 8. Tags */}
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>
                    {isKh ? 'ស្លាក Hashtags' : 'Hashtags (comma separated)'}
                  </label>
                  <input
                    type="text"
                    value={composerForm.tags}
                    onChange={(e) =>
                      setComposerForm({ ...composerForm, tags: e.target.value })
                    }
                    placeholder="#Refill, #Beverage, #FIFO, #RestockReady"
                    style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => setIsComposerOpen(false)}
                >
                  {isKh ? 'បោះបង់' : 'Cancel'}
                </button>
                <button type="submit" className="btn primary" disabled={isPublishing}>
                  🚀 {isKh ? 'បង្ហោះលើបណ្តាញសង្គមផ្ទៃក្នុង' : 'Publish to Feed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL AUDIT DOSSIER MODAL */}
      {selectedDossierPost && (
        <div
          className="modal-overlay audit-modal-overlay"
          style={{ zIndex: 99998, backgroundColor: 'rgba(2, 6, 23, 0.78)', backdropFilter: 'blur(6px)' }}
          onClick={() => setSelectedDossierPost(null)}
        >
          <div
            className="modal-dialog audit-modal-dialog"
            style={{
              maxWidth: 740,
              backgroundColor: 'var(--card-bg)',
              border: '1px solid var(--border)',
              borderRadius: 20,
              padding: 24,
              color: 'var(--text)',
              maxHeight: '88vh',
              overflowY: 'auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: 14, marginBottom: 18 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 20 }}>📋</span>
                  <h3 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: 'var(--text-heading)' }}>
                    {isKh ? 'របាយការណ៍លម្អិតនៃការបំពេញស្តុក & សវនកម្ម' : 'Comprehensive Store Audit & Refill Dossier'}
                  </h3>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--mono)' }}>
                  Audit ID: #{selectedDossierPost.id} · Ledger Ref: {selectedDossierPost.movementId || 'N/A'} · {new Date(selectedDossierPost.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                className="btn-close"
                onClick={() => setSelectedDossierPost(null)}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Section 1: Product & Stock Movement */}
              <div style={{ background: 'var(--surface-sunken)', padding: 14, borderRadius: 12, border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 10, textTransform: 'uppercase' }}>
                  📦 {isKh ? 'ព័ត៌មានទំនិញ និងចំនួនស្តុក' : '1. Product & Inventory Movement Breakdown'}
                </div>
                <div className="audit-detail-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, fontSize: 12.5 }}>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Product Name:</span>
                    <strong>{selectedDossierPost.productName}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>SKU / Barcode:</span>
                    <strong style={{ fontFamily: 'var(--mono)' }}>{selectedDossierPost.productSku} / {selectedDossierPost.barcode || '—'}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Department / Brand:</span>
                    <strong>{selectedDossierPost.productCategory} · {selectedDossierPost.brand || 'Standard'}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Batch / Lot Number:</span>
                    <strong style={{ fontFamily: 'var(--mono)', color: '#0284c7' }}>{selectedDossierPost.batchLot || 'LOT-STD'}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Expiration Date:</span>
                    <strong style={{ fontFamily: 'var(--mono)', color: '#059669' }}>{selectedDossierPost.expiryDate || '—'}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Stock Math (Before ➔ Δ ➔ After):</span>
                    <strong>
                      {selectedDossierPost.quantityBefore} ➔{' '}
                      <span style={{ color: Number(selectedDossierPost.quantityChange) < 0 ? '#ef4444' : '#10b981' }}>
                        {Number(selectedDossierPost.quantityChange) > 0 ? `+${selectedDossierPost.quantityChange}` : selectedDossierPost.quantityChange}
                      </span>{' '}
                      ➔ {selectedDossierPost.quantityAfter} {selectedDossierPost.unit}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Section 2: Location Anatomy & Stock Room Route */}
              <div style={{ background: 'var(--surface-sunken)', padding: 14, borderRadius: 12, border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 10, textTransform: 'uppercase' }}>
                  📍 {isKh ? 'រចនាសម្ព័ន្ធកូដទីតាំង និងឃ្លាំងស្តុកភ្ជាប់' : '2. Location Coordinate Anatomy & Stock Room Route'}
                </div>
                <div className="audit-detail-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, fontSize: 12.5 }}>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Store Shelf Location Code:</span>
                    <strong style={{ fontFamily: 'var(--mono)', color: '#2563eb' }}>{selectedDossierPost.locationCode}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Linked Stock Room Code:</span>
                    <strong style={{ fontFamily: 'var(--mono)', color: '#d97706' }}>{selectedDossierPost.stockRoomCode || 'R1-G1-S1'}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Store Area / Branch:</span>
                    <strong>{selectedDossierPost.area || 'STORE'} · {selectedDossierPost.branchName || "B'Groceries BG01"}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Zone / Aisle / Side:</span>
                    <strong>{selectedDossierPost.zone} · {selectedDossierPost.aisle} · {selectedDossierPost.side}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Bay / Shelf / Position:</span>
                    <strong style={{ fontFamily: 'var(--mono)' }}>{selectedDossierPost.bay} · {selectedDossierPost.shelf} · {selectedDossierPost.position}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Movement Route:</span>
                    <strong>{selectedDossierPost.sourceLocation} ➔ {selectedDossierPost.targetDestination}</strong>
                  </div>
                </div>
              </div>

              {/* Section 3: Operator, Verification & Notes */}
              <div style={{ background: 'var(--surface-sunken)', padding: 14, borderRadius: 12, border: '1px solid var(--border)' }}>
                <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--text-muted)', marginBottom: 10, textTransform: 'uppercase' }}>
                  🛡️ {isKh ? 'បុគ្គលិកប្រតិបត្តិការ និងការផ្ទៀងផ្ទាត់' : '3. Operator & Audit Verification Trail'}
                </div>
                <div className="audit-detail-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, fontSize: 12.5, marginBottom: 10 }}>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Performed By:</span>
                    <strong>{selectedDossierPost.author?.fullName} (@{selectedDossierPost.author?.username})</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Role & Shift:</span>
                    <strong>{selectedDossierPost.author?.role} · {selectedDossierPost.shift}</strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 11 }}>Verification Status:</span>
                    <strong style={{ color: selectedDossierPost.status === 'FLAGGED' ? '#ef4444' : '#10b981' }}>
                      {selectedDossierPost.status} ({selectedDossierPost.verifiedBy})
                    </strong>
                  </div>
                </div>
                <div style={{ fontSize: 12.5, padding: '10px 12px', background: 'var(--card-bg)', borderRadius: 8, border: '1px solid var(--border)' }}>
                  <strong>📝 Auditor Observations:</strong> {selectedDossierPost.note}
                </div>
              </div>
            </div>

            <div className="modal-footer" style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn secondary"
                onClick={() => window.print()}
              >
                🖨️ {isKh ? 'បោះពុម្ពរបាយការណ៍នេះ' : 'Print Dossier'}
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => setSelectedDossierPost(null)}
              >
                {isKh ? 'បិទ' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Barcode & QR Camera Scanner Modal */}
      {scannerOpen && (
        <CameraBarcodeScannerModal
          isOpen={scannerOpen}
          onClose={() => setScannerOpen(false)}
          onScan={handleBarcodeScan}
          title={
            scannerTarget === 'search'
              ? 'Scan Shelf QR or Product Barcode to Filter Feed'
              : scannerTarget === 'composer_product'
              ? 'Scan Product Barcode'
              : 'Scan Shelf Location QR Code'
          }
        />
      )}

      {/* PHOTO LIGHTBOX MODAL */}
      {lightboxPhoto && (
        <div
          className="modal-overlay audit-modal-overlay"
          style={{ zIndex: 99999, backgroundColor: 'rgba(2, 6, 23, 0.85)', backdropFilter: 'blur(8px)' }}
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="modal-dialog audit-modal-dialog"
            style={{ maxWidth: 660, backgroundColor: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: 24, padding: 20, color: 'var(--text)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border)', paddingBottom: 12, marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-heading)' }}>
                  <span>📸</span>
                  <span>{isKh ? 'រូបភាពបញ្ជាក់ការផ្ទៀងផ្ទាត់លើធ្នើ' : 'Shelf Refill & Audit Verification Proof Picture'}</span>
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: 12, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                  📍 {lightboxPhoto.locationCode} {lightboxPhoto.stockRoomCode ? `⇄ 📦 ${lightboxPhoto.stockRoomCode}` : ''} · {lightboxPhoto.title}
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <a
                  href={lightboxPhoto.photo}
                  target="_blank"
                  rel="noreferrer"
                  download="audit-proof.jpg"
                  style={{
                    height: 32,
                    padding: '0 10px',
                    borderRadius: 8,
                    backgroundColor: 'var(--surface-sunken)',
                    border: '1px solid var(--border)',
                    color: 'var(--text)',
                    fontSize: 12,
                    fontWeight: 600,
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                  title={isKh ? 'បើករូបភាពពេញ' : 'Open full image in new tab'}
                >
                  <span>↗</span>
                  <span>{isKh ? 'បើកពេញ' : 'Open Full'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(null)}
                  style={{
                    height: 32,
                    width: 32,
                    borderRadius: '50%',
                    backgroundColor: 'var(--surface-sunken)',
                    color: 'var(--text-muted)',
                    border: '1px solid var(--border)',
                    cursor: 'pointer',
                    fontWeight: 700,
                  }}
                >
                  ✕
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 16, overflow: 'hidden', maxHeight: 480 }}>
              <img
                src={lightboxPhoto.photo}
                alt="Audit Proof"
                style={{ maxHeight: '55dvh', maxWidth: '100%', width: 'auto', objectFit: 'contain' }}
              />
            </div>

            <div className="audit-detail-grid" style={{ marginTop: 16, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, fontSize: 12, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10 }}>Operator:</span>
                <strong style={{ color: 'var(--text)' }}>{lightboxPhoto.operator || 'Staff'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10 }}>Stock Math:</span>
                <strong style={{ color: Number(lightboxPhoto.quantity) < 0 ? '#ef4444' : '#10b981' }}>
                  {lightboxPhoto.quantityBefore !== undefined ? `${lightboxPhoto.quantityBefore} ➔ ${lightboxPhoto.quantityAfter} ` : ''}
                  ({Number(lightboxPhoto.quantity) > 0 ? `+${lightboxPhoto.quantity}` : lightboxPhoto.quantity} {lightboxPhoto.unit || ''})
                </strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10 }}>Batch / Expiry:</span>
                <strong style={{ color: '#3b82f6', fontFamily: 'monospace', fontSize: 11 }}>
                  {lightboxPhoto.batchLot || 'LOT-STD'} · {lightboxPhoto.expiryDate || 'Valid'}
                </strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: 10 }}>Timestamp:</span>
                <strong style={{ color: 'var(--text)', fontFamily: 'monospace', fontSize: 11 }}>
                  {lightboxPhoto.timestamp ? new Date(lightboxPhoto.timestamp).toLocaleString() : 'Recent'}
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
