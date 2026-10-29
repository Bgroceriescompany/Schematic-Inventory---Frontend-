const DAY = 86_400_000;
const dateFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' });
export function dashboardDateKey(value) {
  if (!value) return '';
  // Server LocalDateTime values are store-local; offset timestamps are instants.
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?$/.test(value)) return value.slice(0, 10);
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}
const key = timestamp => new Date(timestamp).toISOString().slice(0, 10);
export function dashboardDateRange(period = 'today', now = new Date()) {
  const today = Date.parse(dashboardDateKey(now) + 'T00:00:00Z');
  let start = today, end = today + DAY;
  if (period === 'yesterday') { start -= DAY; end = today; }
  if (period === 'week') start -= ((new Date(today).getUTCDay() + 6) % 7) * DAY;
  if (period === 'month') start = Date.UTC(new Date(today).getUTCFullYear(), new Date(today).getUTCMonth(), 1);
  const dates = [];
  for (let day = start; day < end; day += DAY) dates.push(key(day));
  return { start: key(start), end: key(end), dates };
}
export function inDashboardDateRange(value, range) {
  const date = dashboardDateKey(value);
  return Boolean(date && date >= range.start && date < range.end);
}
export function dashboardActivityTrend(posts, range, locale = 'en') {
  return range.dates.map(date => {
    const daily = posts.filter(post => dashboardDateKey(post.createdAt) === date);
    const short = new Date(date + 'T00:00:00Z').toLocaleDateString(locale, { timeZone: 'UTC', day: 'numeric', month: range.dates.length > 7 ? undefined : 'short' });
    return { day: short, date, refill: daily.filter(p => p.type === 'REFILL').length, audit: daily.filter(p => p.type !== 'REFILL').length };
  });
}
