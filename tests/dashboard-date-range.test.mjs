import test from 'node:test';
import assert from 'node:assert/strict';
import { dashboardDateRange, dashboardDateKey, inDashboardDateRange, dashboardActivityTrend } from '../src/utils/dashboardDateRange.js';
const now = new Date('2026-10-29T06:00:00Z');
test('today and yesterday follow Bangkok midnight, regardless of device timezone',()=>{
 const today=dashboardDateRange('today',now), yesterday=dashboardDateRange('yesterday',now);
 assert.equal(today.start,'2026-10-29');assert.equal(yesterday.start,'2026-10-28');
 assert.equal(inDashboardDateRange('2026-10-28T17:00:00Z',today),true);
 assert.equal(inDashboardDateRange('2026-10-28T16:59:59Z',today),false);
 assert.equal(inDashboardDateRange('2026-10-28T16:59:59Z',yesterday),true);
 assert.equal(dashboardDateKey('2026-10-29T00:30:00'),'2026-10-29');
});
test('this week begins Monday and this month begins on day one',()=>{
 assert.equal(dashboardDateRange('week',now).start,'2026-10-26');assert.equal(dashboardDateRange('month',now).start,'2026-10-01');
 assert.equal(dashboardDateRange('week',new Date('2027-01-01T01:00:00Z')).start,'2026-12-28');
 assert.equal(dashboardDateRange('month',new Date('2027-01-01T01:00:00Z')).start,'2027-01-01');
});
test('selected totals and charts exclude older and invalid activity, retaining zero-activity days',()=>{
 const range=dashboardDateRange('week',now);
 const posts=[{createdAt:'2026-10-25T08:00:00Z',type:'REFILL'},{createdAt:'2026-10-26T08:00:00Z',type:'REFILL'},{createdAt:'2026-10-28T08:00:00Z',type:'STOCK_AUDIT'},{createdAt:'invalid',type:'REFILL'}];
 const selected=posts.filter(p=>inDashboardDateRange(p.createdAt,range));assert.equal(selected.length,2);
 const trend=dashboardActivityTrend(selected,range);assert.equal(trend.length,4);assert.equal(trend[0].refill,1);assert.equal(trend[1].refill,0);assert.equal(trend[2].audit,1);assert.equal(trend[3].audit,0);
});
