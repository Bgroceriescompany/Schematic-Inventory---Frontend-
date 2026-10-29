const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const {transformSync}=require('esbuild');
test('historical dashboard periods count their refills and quantities rather than only today',async()=>{
 const {dashboardDateRange,inDashboardDateRange}=await import('../src/utils/dashboardDateRange.js');
 const module={exports:{}};
 vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/services/auditService.js'),'utf8'),{format:'cjs'}).code,{module,exports:module.exports,require:()=>({}),console});
 const range=dashboardDateRange('yesterday',new Date('2025-12-12T12:00:00Z'));
 const posts=[{id:'p1',type:'REFILL',createdAt:'2025-12-11T08:00:00+07:00',quantityChange:7,author:{fullName:'Test'}},{id:'p2',type:'STOCK_AUDIT',createdAt:'2025-12-11T10:00:00+07:00',author:{fullName:'Test'}},{id:'p3',type:'REFILL',createdAt:'2025-12-10T10:00:00+07:00',quantityChange:99}];
 const selected=posts.filter(p=>inDashboardDateRange(p.createdAt,range));
 const metrics=module.exports.getAuditMetrics(selected,{isInPeriod:d=>inDashboardDateRange(d,range)});
 assert.equal(metrics.todayRefillsCount,1);assert.equal(metrics.unitsReplenishedToday,7);assert.equal(metrics.totalAudits,1);assert.equal(metrics.leaderboard[0].refills,1);
});
