const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {transformSync}=require('esbuild');
async function mount(permission='MODIFY', extraLocations=[]) {
 const access=await import('../src/utils/stockLocationAccess.js'),selection=await import('../src/utils/deductionSelection.js'),service=await import('../src/services/locationDeduction.js');
 const slots=[],effects=[];let cursor=0,tree;const calls=[];
 const products=[{id:'p1',nameEn:'First',sku:'ONE'},{id:'p2',nameEn:'Second',sku:'TWO'},{id:'p3',nameEn:'Store only',sku:'THREE'}];
 const source={id:'loc',code:'WH-01',area:'WAREHOUSE'};
 const stockRows=products.slice(0,2).map(p=>({productId:p.id,locationId:'loc',qty:5}));
 const react={createElement:(type,props,...children)=>({type,props:{...props,children}}),useState(initial){const i=cursor++;if(!(i in slots))slots[i]=initial;return [slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v]},useRef(v){return slots[cursor++]||=( {current:v})},useEffect(fn,deps){const i=cursor++,old=slots[i];if(!old||deps.some((v,j)=>v!==old[j])){slots[i]=deps;effects.push(fn);}}};
 function ProductBrowser(){};
 const module={exports:{}};
 vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/pages/Stock/DeductLocationSection.jsx'),'utf8'),{loader:'jsx',format:'cjs'}).code,{module,exports:module.exports,crypto:require('node:crypto'),localStorage:{getItem:()=>null},window:{dispatchEvent(){}},CustomEvent:class{},require:id=>id==='react'?react:id.includes('ProductBrowser')?{default:ProductBrowser,__esModule:true,productTitle:p=>p.nameEn}:id.includes('mapping/roles')?{useRoles:()=>({getRolePermission:()=>permission})}:id.includes('useLocationStock')?{useLocationStock:()=>({stockRows,stockLoading:false,stockError:'',refreshStock(){}})}:id.includes('stockLocationAccess')?access:id.includes('deductionSelection')?selection:id.includes('locationDeduction')?service:id.includes('api/api')?{stockAPI:{getOnHand:async()=>({success:true,data:stockRows}),deductBatch:async lines=>{calls.push(lines);return {success:true,data:lines.map((line,i)=>({...line,id:'m'+i}))}}}}:id.includes('auditService')?{getAuditAuthor:user=>user,safeSaveRefillHistory(){},createAuditPost(){}}:{} });
 function render(){cursor=0;tree=module.exports.default({products,locations:[source,{id:'store',code:'STORE-01',area:'STORE'},...extraLocations],user:{role:'ADMIN',username:'admin'},reasons:[{id:'OTHER',labelEn:'Other'}]});while(effects.length)effects.shift()();return tree;}
 function nodes(){const out=[];function walk(n){if(Array.isArray(n))return n.forEach(walk);if(n&&typeof n==='object'){out.push(n);walk(n.props?.children)}}walk(tree);return out;}
 render();return {render,nodes,calls,products,ProductBrowser};
}
test('deduction UI selects two products at a location and submits one confirmed batch',async()=>{
 const app=await mount();assert.equal(app.nodes().some(n=>n.type===app.ProductBrowser),false);
 const source=app.nodes().find(n=>n.type==='button'&&n.props['aria-label']==='Deduct from WH-01');assert.ok(source);source.props.onClick();app.render();
 const picker=app.nodes().find(n=>n.type===app.ProductBrowser);assert.equal(picker.props.products.length,2);picker.props.products.forEach(p=>picker.props.onSelect(p));app.render();
 const review=app.nodes().find(n=>n.type==='button'&&n.props.children.flat().includes('Review deduction · '));assert.ok(review);assert.equal(Boolean(review.props.disabled),false);review.props.onClick();app.render();
 const confirm=app.nodes().find(n=>n.type==='button'&&n.props.children.includes('Confirm deduction of 2 products'));assert.ok(confirm);await Promise.all([confirm.props.onClick(),confirm.props.onClick()]);
 app.render();assert.ok(JSON.stringify(app.nodes().find(n=>n.props?.role==='status')).includes('2 products deducted successfully'));assert.equal(app.calls.length,1);assert.equal(app.calls[0].length,2);assert.equal(app.calls[0][0].refDoc,app.calls[0][1].refDoc);
});
test('deduction UI disables review when role has no source permission',async()=>{
 const app=await mount('NONE');assert.equal(app.nodes().some(n=>n.type===app.ProductBrowser),false);
 assert.equal(app.nodes().some(n=>n.type==='button'&&n.props['aria-label']==='Deduct from WH-01'),false);
 const review=app.nodes().find(n=>n.type==='button'&&n.props.children.flat().includes('Review deduction · '));assert.equal(review.props.disabled,true);
});

test('source search filters location cards and clearing restores them',async()=>{
 const app=await mount();
 app.nodes().find(n=>n.props?.['aria-label']==='Search deduction location').props.onChange({target:{value:'missing'}});app.render();
 assert.equal(app.nodes().some(n=>n.props?.['aria-label']==='Deduct from WH-01'),false);
 app.nodes().find(n=>n.type==='button'&&n.props.children.includes('Clear search')).props.onClick();app.render();
 assert.ok(app.nodes().find(n=>n.props?.['aria-label']==='Deduct from WH-01'));
});

test('switching source clears selection and only shows products from the new location',async()=>{
 const app=await mount();app.nodes().find(n=>n.props?.['aria-label']==='Deduct from WH-01').props.onClick();app.render();
 app.nodes().find(n=>n.type===app.ProductBrowser).props.onSelect(app.products[0]);app.render();
 app.nodes().find(n=>n.props?.['aria-label']==='Deduct from STORE-01').props.onClick();app.render();
 assert.equal(app.nodes().some(n=>n.type===app.ProductBrowser),false);
 assert.ok(JSON.stringify(app.nodes()).includes('No products in stock at this location'));
 assert.equal(app.nodes().find(n=>n.type==='button'&&n.props.children.flat().includes('Review deduction · ')).props.disabled,true);
});
test('area filter shows the chosen area before product selection',async()=>{
 const app=await mount();app.nodes().find(n=>n.type==='button'&&n.props.children.includes('Main Store')).props.onClick();app.render();
 assert.equal(app.nodes().some(n=>n.props?.['aria-label']==='Deduct from WH-01'),false);
 assert.ok(app.nodes().find(n=>n.props?.['aria-label']==='Deduct from STORE-01'));
});

test('location pages show nine cards, navigate both ways, and reset on search and area changes',async()=>{
 const app=await mount('MODIFY',Array.from({length:18},(_,i)=>({id:'extra'+i,code:'EX-'+i,area:'WAREHOUSE'})));
 const cards=()=>app.nodes().filter(n=>n.props?.className==='deduct-location-card');
 const button=label=>app.nodes().find(n=>n.type==='button'&&n.props.children.includes(label));
 assert.equal(cards().length,9);assert.equal(button('Previous').props.disabled,true);
 button('Next').props.onClick();app.render();assert.equal(cards().length,9);assert.equal(cards()[0].props['aria-label'],'Deduct from EX-7');
 button('Next').props.onClick();app.render();assert.equal(cards().length,2);assert.equal(button('Next').props.disabled,true);
 button('Previous').props.onClick();app.render();assert.equal(cards().length,9);
 app.nodes().find(n=>n.props?.['aria-label']==='Search deduction location').props.onChange({target:{value:'EX-17'}});app.render();assert.equal(cards().length,1);assert.equal(button('Previous').props.disabled,true);
 button('Clear search').props.onClick();app.render();assert.equal(cards()[0].props['aria-label'],'Deduct from WH-01');
 button('Next').props.onClick();app.render();button('Main Store').props.onClick();app.render();assert.equal(cards().length,1);assert.equal(cards()[0].props['aria-label'],'Deduct from STORE-01');assert.equal(button('Previous').props.disabled,true);
});
