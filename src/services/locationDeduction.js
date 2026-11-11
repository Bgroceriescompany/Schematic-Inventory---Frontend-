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

export async function executeLocationDeductionBatch(inputs, { getOnHand, submit, checkStock = true }) {
  if (!Array.isArray(inputs) || !inputs.length || inputs.length > 200) throw new Error('Select 1–200 products.');
  const location = inputs[0].locationId;
  if (!location || inputs.some(input => input.locationId !== location || !Number.isSafeInteger(input.qty) || input.qty <= 0) || new Set(inputs.map(input => input.productId)).size !== inputs.length) throw new Error('Choose unique products and positive whole quantities at one location.');
  if (checkStock) {
  const rows = await loadAllLocationStock(page => getOnHand({ ...page, locationId: location }));
  const balances = new Map();
  for (const row of rows) {
    if (!Number.isSafeInteger(Number(row.qty)) || Number(row.qty) < 0) throw new Error('Current location stock is unavailable.');
    balances.set(String(row.productId), (balances.get(String(row.productId)) || 0) + Number(row.qty));
  }
  for (const input of inputs) if (input.qty > (balances.get(String(input.productId)) || 0)) throw new Error(`Insufficient stock for product ${input.productId} at this location.`);
  }
  const response = await submit(inputs);
  if (response?.success !== true || !Array.isArray(response.data) || response.data.length !== inputs.length || inputs.some(input => !response.data.some(row => row.id && String(row.productId) === String(input.productId) && Number(row.qty) === input.qty))) throw new Error(response?.message || 'Deduction was not fully confirmed. Retry with the same reference.');
  return response.data;
}
