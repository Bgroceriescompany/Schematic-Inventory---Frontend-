// Public API entry point. Implementations are organised by feature.
// Existing imports remain supported; new code may import feature modules directly.

export { auditPostAPI, roleActivityAPI, activityLogAPI } from './audit.js';
export { authAPI, userAPI, roleAPI } from './auth.js';
export {
  productAPI,
  adminProductAPI,
  adminAttributeAPI,
  adminProductScaleAPI,
  adminPriceHistoryAPI,
  adminCostChangeLogAPI,
  adminAttributeChangeLogAPI,
  adminProductSupplierLinkAPI,
  adminSerialNumberAPI,
} from './products.js';
export { loadStockCollection, saveStockCollection } from './cache.js';
export {
  convertPlanogramProductsToCategories,
  syncStockCategories,
  loadStockCategories,
  adminCategoryAPI,
} from './categories.js';
export { adminProductGroupAPI } from './productGroups.js';
export { syncLocationCodeToPlanogramDb, loadStockLocationCodes } from './locationCache.js';
export { adminLocationCodeAPI, locationCodeAPI, adminLocationAPI } from './locations.js';
export { adminBrandAPI } from './brands.js';
export { adminUnitAPI } from './units.js';
export { adminSupplierGroupAPI, adminSupplierAPI } from './suppliers.js';
export { adminCustomerAPI, memberAPI, adminCustomerGroupAPI } from './customers.js';
export { jobAPI, publicAPI, applicationAPI } from './recruitment.js';
export { orderAPI, dashboardAPI } from './dashboard.js';
export {
  adminReceiveDocAPI,
  receivingAPI,
  adminIssueDocAPI,
  adminAdjustmentDocAPI,
  adminStockDocAPI,
  adminTransferAPI,
} from './inventoryDocuments.js';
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
export { stockAPI } from './stock.js';
export { refillAPI, replenishAPI } from './replenishment.js';
export { planogramAPI } from './planogram.js';
