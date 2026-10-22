const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const { transformSync } = require('esbuild');
async function mount({sourceQty=[4,6],failLoad=false,failTransfer=false}={}) {
  const {loadAllLocationStock,stockFlowArea}=await import('../src/utils/productLocationStock.js');
  const slots=[],effects=[];let cursor=0,tree;
  const source={id:'source',code:'WH-01',area:'WAREHOUSE'},dest={id:'dest',code:'SR-01',area:'STOCK_ROOM'};
  const product={id:'p1',sku:'SKU-1',nameEn:'Product',unit:'UNIT',onHand:999};
  const calls={batches:[],transfers:[],history:[],audit:[],success:[],alerts:[]};
  const react={createElement:(type,props,...children)=>({type,props:{...props,children}}),
    useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]},
    useRef(value){const i=cursor++;return slots[i]||={current:value}},useMemo:fn=>fn(),
    useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((v,j)=>v!==old.deps[j])){old?.cleanup?.();slots[i]={deps};effects.push(()=>{slots[i].cleanup=fn()})}}};
  const api={getOnHand:async params=>{if(failLoad)throw Error('Offline');return {success:true,data:{content:params.locationId==='source'?[...sourceQty.map((qty,i)=>({id:String(i),productId:'p1',qty})), ...(!params.productId ? [{id:'second',productId:'p2',qty:3}] : [])]:[{id:'d',qty:2}],last:true}}},
    transferBatch:async req=>{calls.batches.push(req);if(failTransfer)throw Error('Insufficient stock');return {success:true,data:req.map((r,i)=>({id:'mov-'+i}))}},
    transfer:async req=>{calls.transfers.push(req);if(failTransfer)throw Error('Insufficient stock');return {success:true,data:{id:'mov-1'}}}};
  const module={exports:{}};
  vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/pages/Stock/TransferLocationSection.jsx'),'utf8'),{loader:'jsx',format:'cjs'}).code,
    {module,exports:module.exports,console:{warn(){},error(){}},crypto:require('node:crypto'),alert:x=>calls.alerts.push(x),window:{dispatchEvent(){}},CustomEvent:class{},localStorage:{getItem:()=>null},
    require:id=>id==='react'?react:id.includes('productLocationStock')?{loadAllLocationStock,stockFlowArea}:id.includes('/api/')?{stockAPI:api}:id.includes('auditService')?{getAuditAuthor:user=>user,safeSaveRefillHistory:x=>calls.history.push(x),createAuditPost:x=>calls.audit.push(x)}:{CameraBarcodeScannerModal:()=>null}});
  const render=()=>{cursor=0;tree=module.exports.default({user:{id:7,username:'operator',fullName:'Actual Operator',role:'STOCK_CONTROLLER'},locations:[source,dest],products:[product,{id:'p2',sku:'SKU-2',nameEn:'Second product',unit:'UNIT'}],selectedLocation:source,selectedProduct:product,onTransferSuccess:x=>calls.success.push(x)});while(effects.length)effects.shift()();return tree};
  const nodes=()=>{const out=[];function walk(n){if(Array.isArray(n))return n.forEach(walk);if(n&&typeof n==='object'){out.push(n);walk(n.props?.children)}}walk(tree);return out};
  const text=n=>Array.isArray(n)?n.map(text).join(''):n&&typeof n==='object'?text(n.props?.children):String(n??'');
  const settle=async()=>{for(let i=0;i<6;i++){render();await new Promise(resolve=>setImmediate(resolve))}};
  await settle();nodes().find(n=>n.type==='input'&&n.props.placeholder?.includes('Search Stock Room')).props.onFocus();render();
  nodes().find(n=>n.type==='div'&&n.props.onClick&&text(n).includes('SR-01')).props.onClick();await settle();
  return {calls,nodes,text,settle,selectProducts:async()=>{const picker=()=>nodes().find(n=>Array.isArray(n.props?.selectedProducts));picker().props.onSelect(product);render();picker().props.onSelect({id:'p2'});await settle()},button:()=>nodes().find(n=>n.type==='button'&&text(n).includes('Confirm Transfer:'))};
}
test('transfer sums actual batches and preserves original lots',async()=>{const h=await mount();assert.equal(h.button().props.disabled,false);assert.ok(h.nodes().some(n=>h.text(n).includes('Max Available: 10')));await h.button().props.onClick();assert.equal(h.calls.transfers.length,1);assert.equal(h.calls.transfers[0].batchNo,null);assert.equal(h.calls.transfers[0].qty,1);assert.equal(h.calls.success.length,1)});
test('empty source never uses product total or sample stock',async()=>{const h=await mount({sourceQty:[]});assert.equal(h.button().props.disabled,true);await h.button().props.onClick();assert.equal(h.calls.transfers.length,0)});
test('lookup failure blocks transfers',async()=>{const h=await mount({failLoad:true});assert.equal(h.button().props.disabled,true);await h.button().props.onClick();assert.equal(h.calls.transfers.length,0)});
test('backend rejection never produces a success or audit',async()=>{const h=await mount({failTransfer:true});await h.button().props.onClick();assert.equal(h.calls.transfers.length,1);assert.equal(h.calls.success.length,0);assert.equal(h.calls.history.length,0);assert.equal(h.calls.audit.length,0)});
test('rapid repeated clicks submit once',async()=>{const h=await mount();await Promise.all([h.button().props.onClick(),h.button().props.onClick()]);assert.equal(h.calls.transfers.length,1)});

test('multiple products submit one batch with independent quantities and one request on double click',async()=>{
  const h=await mount();await h.selectProducts();assert.equal(h.button().props.disabled,false);
  await Promise.all([h.button().props.onClick(),h.button().props.onClick()]);
  assert.equal(h.calls.batches.length,1);assert.equal(h.calls.batches[0].length,2);assert.equal(h.calls.transfers.length,0);
  assert.equal(h.calls.batches[0][0].refDoc,h.calls.batches[0][1].refDoc);assert.equal(h.calls.success.length,1);
});
test('batch rejection does not report a successful movement',async()=>{const h=await mount({failTransfer:true});await h.selectProducts();await h.button().props.onClick();assert.equal(h.calls.batches.length,1);assert.equal(h.calls.success.length,0)});
