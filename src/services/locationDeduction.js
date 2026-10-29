import { loadAllLocationStock } from '../utils/productLocationStock.js';

export async function executeLocationDeduction(input, { getOnHand, submit }) {
  if (!Number.isSafeInteger(input.qty) || input.qty <= 0) throw new Error('Enter a positive whole deduction quantity.');
  const rows = await loadAllLocationStock(page => getOnHand({ ...page, productId: input.productId, locationId: input.locationId }));
  if (rows.some(row => !Number.isFinite(Number(row.qty)))) throw new Error('Current location balance is unavailable.');
  const before = rows.reduce((sum, row) => sum + Number(row.qty), 0);
  if (input.qty > before) throw new Error(`Only ${before} units are available at this location.`);
  const response = await submit(input);
  if (response?.success !== true || !response?.data?.id) throw new Error(response?.message || 'The deduction was not confirmed by the backend.');
  return { movement: response.data, before, after: before - input.qty };
}
