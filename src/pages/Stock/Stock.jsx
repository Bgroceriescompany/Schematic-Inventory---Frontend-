import { useStockAccess } from '../../mapping/useStockAccess';
import WarehouseLocationCodes from './WarehouseLocationCodes';
import React from 'react';
import { MemoryRouter, Routes, Route, Link, useLocation, useNavigate, Navigate } from 'react-router-dom';
import { LanguageProvider, useLanguage } from '../../context/LanguageContext';
import { ThemeProvider, useTheme } from '../../context/ThemeContext';
import { NotificationProvider } from '../../context/NotificationContext';
import { AuthProvider } from '../../context/AuthContext';
import { useRoles } from '../../mapping/roles';
import { useAuth as useAppAuth } from '../../mapping/auth';
import './stockTailwind.css';
import './ProductsHub.css';
import './StocksList.css';
import './stockUI.css';

// Stock components
import ProductsHub from './ProductsHub';
import { StocksList } from './StocksList';
import AddProducts from './AddProducts';
import ProductGroups from './ProductGroups';
import Categories from './Categories';
import LocationCodes from './LocationCodes';
import LocationCodesHub from './LocationCodesHub';
import Brands from './Brands';
import { Units } from './Units';
import TransactionSection from './TransactionSection';
import ProductsQuantitiesSection from './ProductsQuantitiesSection';
import PrintLabelSection from './PrintLabelSection';
import ProductScaleSection from './ProductScaleSection';
import SerialInformationSection from './SerialInformationSection';

// Refill Mapping products view
import ProductsPage from '../ProductsPage';
import AddProductRefillLocation from './AddProductRefillLocation';
import RefillAuditReport from './RefillAuditReport';
import ImportPlanogramModal from './ImportPlanogramModal';


// Phase 3: Fixtures, Canonical Codes, Alias Resolver & Safe Import
import FixturesManager from './FixturesManager';
import LocationAliasResolver from './LocationAliasResolver';
import SafeLocationImportModal from './SafeLocationImportModal';



function StockNavigationHeader() {
  const { canOpen, canImportAll } = useStockAccess();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [importKind, setImportKind] = React.useState(null);
  React.useEffect(() => {
    const open = () => { if (canImportAll) setImportKind('planogram'); };
    window.addEventListener('open_planogram_import', open);
    return () => window.removeEventListener('open_planogram_import', open);
  }, [canImportAll]);
  const links = [
    ['/admin/stock', 'Stock Hub'], ['/admin/products/all', 'All Inventory'],
    ['/admin/products/add', 'Add Product'], ['/admin/products/location-codes', 'Location Codes'],
    ['/admin/products/add-product-refill-location', 'Add & Refill Location'],
    ['/admin/products/stock-transfer', 'Stock Transfer'],
    ['/admin/products/refill-audit-report', 'Refill Audit Report'], ['/refill-mapping', 'Store Shelf Mapping'],
    ['/admin/stock/fixtures', 'Fixtures & Shelving'], ['/admin/stock/alias-resolver', 'Alias Resolver'],
  ];
  return <div className="stock-nav-topbar no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: 16, marginBottom: 16 }}>
    {links.filter(([path]) => canOpen(path)).map(([path, label]) => <button type="button" key={path} className={pathname === path ? 'chip active' : 'chip'} onClick={() => navigate(path)}>{label}</button>)}
    {canImportAll && <><button type="button" className="chip" onClick={() => setImportKind('safe')}>Safe Import</button><button type="button" className="chip" onClick={() => setImportKind('planogram')}>Import Planogram</button>
      <ImportPlanogramModal open={importKind === 'planogram'} onClose={() => setImportKind(null)} />
      <SafeLocationImportModal isOpen={importKind === 'safe'} onClose={() => setImportKind(null)} /></>}
  </div>;
}

function StockRouteGuard({ children }) {
  const { pathname } = useLocation();
  const { canOpen, permission } = useStockAccess();
  if (!canOpen(pathname)) return <div role="alert" className="notice error">You do not have access to this feature. <Link to="/admin/stock">Open available features</Link></div>;
  if (['/', '/admin', '/admin/stock', '/admin/products'].includes(pathname) && permission('stock') === 'NO_ACCESS') return <Navigate to="/admin/products/location-codes" replace />;
  return children;
}

function StockRoutes() {
  const navigate = useNavigate();

  React.useEffect(() => {
    const targetRoute = sessionStorage.getItem('stock_target_route');
    const targetAction = sessionStorage.getItem('stock_target_action');
    const targetArea = sessionStorage.getItem('stock_target_area');
    const targetLocation = sessionStorage.getItem('stock_target_location');
    const targetMode = sessionStorage.getItem('stock_target_mode');
    const targetProductId = sessionStorage.getItem('stock_target_product_id');
    const targetProductSku = sessionStorage.getItem('stock_target_product_sku');
    const targetQuantity = sessionStorage.getItem('stock_target_quantity');
    if (targetRoute) {
      sessionStorage.removeItem('stock_target_route');
      navigate(targetRoute, {
        state: {
          openCreate: targetAction === 'create',
          area: targetArea,
          locationCode: targetLocation,
          mode: targetMode,
          productId: targetProductId,
          productSku: targetProductSku,
          quantity: targetQuantity,
        },
      });
    }

    const handleNav = (e) => {
      if (e.detail?.route) {
        navigate(e.detail.route, {
          state: {
            openCreate: e.detail.action === 'create',
            area: e.detail.area,
            locationCode: e.detail.locationCode,
            mode: e.detail.mode,
            productId: e.detail.productId,
            productSku: e.detail.productSku,
            quantity: e.detail.quantity,
          },
        });
      }
    };
    window.addEventListener('navigate_to_stock', handleNav);
    return () => window.removeEventListener('navigate_to_stock', handleNav);
  }, [navigate]);

  return (
    <div className="stock-module-container" style={{ width: '100%' }}>
      <StockNavigationHeader />
      <StockRouteGuard><Routes>
        {/* Hub / Main Landing */}
        <Route path="/" element={<ProductsHub />} />
        <Route path="/admin" element={<ProductsHub />} />
        <Route path="/admin/stock" element={<ProductsHub />} />
        <Route path="/admin/products" element={<ProductsHub />} />

        {/* Master Stock Inventory Table */}
        <Route path="/admin/products/all" element={<StocksList />} />
        <Route path="/admin/stocks/all" element={<StocksList />} />

        {/* Add / Edit / Manage Products */}
        <Route path="/admin/products/add" element={<AddProducts />} />
        <Route path="/admin/products/manage" element={<AddProducts />} />
        <Route path="/admin/products/edit" element={<AddProducts />} />

        {/* Master Data */}
        <Route path="/admin/products/groups" element={<ProductGroups />} />
        <Route path="/admin/products/categories" element={<Categories />} />
        {/* Location Codes Hub (Landing Page) */}
        <Route path="/admin/products/location-codes" element={<LocationCodesHub />} />
        <Route path="/admin/products/locations" element={<LocationCodesHub />} />
        <Route path="/admin/locations" element={<LocationCodesHub />} />
        {/* Location Codes - Main Store & Stock Room Tables */}
        <Route path="/admin/products/location-codes/main-store" element={<LocationCodes areaFilter="STORE" />} />
        <Route path="/admin/products/location-codes/warehouse" element={<WarehouseLocationCodes />} />
        <Route path="/admin/products/location-codes/stock-room" element={<LocationCodes areaFilter="STOCK_ROOM" />} />
        <Route path="/admin/products/brands" element={<Brands />} />
        <Route path="/admin/products/units" element={<Units />} />

        {/* Operations */}
        <Route
          path="/admin/products/receive-products"
          element={<TransactionSection sectionKey="receive-products" key="receive-products" />}
        />
        <Route
          path="/admin/products/issue-products"
          element={<TransactionSection sectionKey="issue-products" key="issue-products" />}
        />
        <Route path="/admin/products/adjustment-products" element={<Navigate to="/admin/stock" replace />} />
        <Route path="/admin/products/products-quantities" element={<ProductsQuantitiesSection />} />
        <Route path="/admin/products/print-label" element={<PrintLabelSection />} />
        <Route path="/admin/products/products-scale" element={<ProductScaleSection />} />
        <Route path="/admin/products/serial-information" element={<SerialInformationSection />} />

        {/* Add Product & Refill with Location Code */}
        <Route path="/admin/products/add-product-refill-location" element={<AddProductRefillLocation />} />
        <Route path="/admin/products/refill-location-code" element={<AddProductRefillLocation />} />
        <Route path="/admin/stock/refill-location" element={<AddProductRefillLocation />} />
        <Route path="/admin/products/stock-transfer" element={<AddProductRefillLocation initialMode="TRANSFER" />} />
        <Route path="/admin/stock/transfer" element={<AddProductRefillLocation initialMode="TRANSFER" />} />

        {/* Refill Activity & Verification Audit Log Report */}
        <Route path="/admin/products/refill-audit-report" element={<RefillAuditReport />} />
        <Route path="/admin/stock/refill-audit-report" element={<RefillAuditReport />} />
        <Route path="/admin/stock/audit-report" element={<RefillAuditReport />} />

        {/* Store Location Refill Mapping products manager */}
        <Route path="/refill-mapping" element={<ProductsPage />} />


        {/* Phase 3: Fixtures & Canonical Location Generator & Alias Resolver */}
        <Route path="/admin/stock/fixtures" element={<FixturesManager />} />
        <Route path="/admin/products/fixtures" element={<FixturesManager />} />
        <Route path="/admin/stock/alias-resolver" element={<LocationAliasResolver />} />
        <Route path="/admin/products/alias-resolver" element={<LocationAliasResolver />} />


        {/* Fallback */}
        <Route path="*" element={<Navigate to="/admin/stock" replace />} />
      </Routes></StockRouteGuard>
    </div>
  );
}

export default function Stock({ initialRoute }) {
  const targetRoute = sessionStorage.getItem('stock_target_route') || initialRoute || '/admin/stock';

  return (
    <LanguageProvider>
      <NotificationProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[targetRoute]}>
            <StockRoutes />
          </MemoryRouter>
        </AuthProvider>
      </NotificationProvider>
    </LanguageProvider>
  );
}

export { Stock };
