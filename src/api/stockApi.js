// Public API entry point. Implementations are organised by feature.
// Existing imports remain supported; new code may import feature modules directly.

export { authAPI, userAPI, roleAPI } from './auth.js';
export {
  productAPI,
  adminAttributeAPI,
  adminProductScaleAPI,
  adminPriceHistoryAPI,
  adminCostChangeLogAPI,
  adminAttributeChangeLogAPI,
  adminProductSupplierLinkAPI,
  adminSerialNumberAPI,
} from './products.js';
export { adminProductAPI } from './legacy/products.js';
export { adminProductGroupAPI } from './legacy/productGroups.js';
export { adminCategoryAPI } from './legacy/categories.js';
export { adminBrandAPI } from './legacy/brands.js';
export { adminUnitAPI } from './legacy/units.js';
export { adminSupplierGroupAPI, adminSupplierAPI } from './suppliers.js';
export { adminCustomerAPI, memberAPI, adminCustomerGroupAPI } from './customers.js';
export { jobAPI, publicAPI, applicationAPI } from './recruitment.js';
export { orderAPI } from './dashboard.js';
export { dashboardAPI } from './legacy/dashboard.js';
export {
  adminReceiveDocAPI,
  adminIssueDocAPI,
  adminStockDocAPI,
  adminTransferAPI,
} from './inventoryDocuments.js';
export { adminAdjustmentDocAPI, receivingAPI } from './legacy/inventoryDocuments.js';
export { activityLogAPI } from './audit.js';
export {
  adminSaleInvoiceAPI,
  adminReturnInvoiceAPI,
  adminSalePromotionAPI,
  adminQuotationAPI,
  adminSaleOrderAPI,
  adminWebOrderAPI,
  adminConsignmentAPI,
} from './sales.js';
export {
  adminShipmentAPI,
  adminReturnShipmentAPI,
  adminShipmentTariffAPI,
  adminShipmentMethodAPI,
} from './shipping.js';
export {
  adminCustomerDepositAPI,
  adminArCollectionAPI,
  adminCustomerRefundAPI,
  adminAgingInvoiceAPI,
} from './receivables.js';
export {
  adminPaymentTermAPI,
  adminTermConditionAPI,
  taxAPI,
  currencyAPI,
  priceBookAPI,
  approvalTypeAPI,
  paymentTypeAPI,
  termsConditionAPI,
} from './settings.js';
export {
  adminBankAccountAPI,
  adminCashOperationAPI,
  adminCashCategoryAPI,
  adminBankTransactionAPI,
  adminBankTransferAPI,
} from './banking.js';
export {
  adminRequisitionAPI,
  adminPurchaseOrderAPI,
  adminReceiptPOAPI,
  adminPendingReceiptPOAPI,
  adminReturnReceiptPOAPI,
} from './purchasing.js';
export {
  adminEnterBillAPI,
  adminBillPaymentAPI,
  adminEnterFreightAPI,
  adminSupplierDepositAPI,
  adminSupplierRefundAPI,
} from './payables.js';
export {
  adminEmployeeAPI,
  adminOfficeAPI,
  adminDepartmentAPI,
  adminSectionAPI,
  adminPositionAPI,
  companyAPI,
  outletAPI,
  locationAPI,
} from './organisation.js';
export {
  mailConfigAPI,
  paymentGatewayAPI,
  templateAPI,
  apiKeyAPI,
  stationAPI,
  syncNotificationAPI,
  communicationAPI,
  invoiceFormatAPI,
  dualDisplayAPI,
} from './integrations.js';
export { stockAPI } from './legacy/stock.js';
export { refillAPI, replenishAPI } from './replenishment.js';
export { planogramAPI } from './planogram.js';
export { fixtureAPI, aliasAPI, safeImportAPI } from './fixtures.js';
export { saleAPI, expiryAPI, cycleCountAPI } from './stockOperations.js';
