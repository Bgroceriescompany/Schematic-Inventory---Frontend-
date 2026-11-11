import { dashboardDateKey } from './dashboardDateRange.js';

const DAY = 86400000;
const shift = (day, days) => new Date(Date.parse(day + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10);

export const reportTimestamp = row => row.timestamp || row.createdAt || row.date || row.occurredAt || '';

// Calendar days in the store timezone, including the whole first and last day.
export function matchesReportDate(value, preset = 'ALL', start = '', end = '', now = new Date()) {
  if (preset === 'ALL') return true;
  const date = dashboardDateKey(value);
  if (!date) return false;
  const today = dashboardDateKey(now);
  if (preset === 'TODAY') return date === today;
  if (preset === 'YESTERDAY') return date === shift(today, -1);
  if (preset === '7DAYS') return date >= shift(today, -6) && date <= today;
  if (preset === 'MONTH' || preset === '30DAYS') return date >= shift(today, -29) && date <= today;
  if (preset === 'CUSTOM') return (!start || date >= start) && (!end || date <= end);
  return true;
}
