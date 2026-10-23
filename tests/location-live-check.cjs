const {buildSync}=require('esbuild'); const vm=require('node:vm');const assert=require('node:assert/strict');
const cache=new Map(),moduleApi={exports:{}};
const bundle=buildSync({entryPoints:['src/services/locationAssignment.js'],bundle:true,platform:'node',format:'cjs',write:false}).outputFiles[0].text;
vm.runInNewContext(bundle,{module:moduleApi,exports:moduleApi.exports,fetch:(url,opts)=>fetch('http://localhost:8083'+url,opts),FormData,console,localStorage:{getItem:k=>cache.get(k)||null,setItem:(k,v)=>cache.set(k,v)},window:{dispatchEvent(){}},CustomEvent:class{},Event:class{}});
const base='http://localhost:8083/api';
async function req(path,method='GET',data){const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})});const body=await r.json();if(!r.ok||body.success===false)throw Error(JSON.stringify(body));return body.data;}
(async()=>{let made=[];try{
 const token=Date.now();const store=await req('/locations','POST',{id:'qa-store-'+token,code:'QA-STORE-'+token,area:'STORE',zone:'QA',active:true});made.push(store.id);
 const room=await req('/locations','POST',{id:'qa-room-'+token,code:'QA-ROOM-'+token,area:'STOCK_ROOM',zone:'QA',active:true});made.push(room.id);
 const product=(await req('/admin/products'))[0];assert.ok(product.id);
 await moduleApi.exports.saveLinkedLocation({...store,linkedStockRoom:room.code,stockRoomLocation:room.code,productId:product.id},[store,room]);
 const savedStore=await req('/locations/'+store.id),savedRoom=await req('/locations/'+room.id);
 assert.equal(savedStore.productId,product.id);assert.equal(savedStore.stockRoomLocationCode,room.code);assert.equal(savedRoom.mainStoreLocationCode,store.code);
 console.log('PASS: product assignment survives server reload; Main Store and Stock Room links persist both ways.');
 await moduleApi.exports.saveLinkedLocation({...savedRoom,linkedStoreLocations:[],linkedStoreLocation:''},[savedStore,savedRoom]);
 const cleared=await req('/locations/'+store.id);assert.ok(!cleared.stockRoomLocationCode);console.log('PASS: unlink clears reverse link.');
}finally{for(const id of made.reverse())await req('/locations/'+id,'DELETE');console.log('Temporary test locations removed.');}})().catch(e=>{console.error(e);process.exitCode=1});
