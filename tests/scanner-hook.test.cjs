const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), vm=require('node:vm');
const {transformSync}=require('esbuild');
async function mount() {
  const {createScannerSession}=await import('../src/utils/scannerSession.js');
  const slots=[],effects=[],instances=[];let cursor=0,hook,callback=()=>{};
  const same=(a,b)=>a&&b&&a.length===b.length&&a.every((v,i)=>v===b[i]);
  const react={useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v}]},useRef(value){const i=cursor++;return slots[i]||={current:value}},useCallback(fn,deps){const i=cursor++;if(!same(slots[i]?.deps,deps))slots[i]={fn,deps};return slots[i].fn},useEffect(fn,deps){const i=cursor++;if(!same(slots[i]?.deps,deps)){slots[i]?.cleanup?.();slots[i]={deps};effects.push(()=>{slots[i].cleanup=fn()})}}};
  const track={getSettings:()=>({deviceId:'rear-main',facingMode:'environment'}),getCapabilities:()=>({torch:true}),applyConstraints:async()=>{}};
  class Scanner {constructor(){this.calls=[];instances.push(this)}async start(selector,config,result){this.calls.push({selector,config});this.result=result;this.isScanning=true}async stop(){this.isScanning=false}clear(){}resume(){}}
  const module={exports:{}};
  vm.runInNewContext(transformSync(fs.readFileSync(require.resolve('../src/hooks/useCameraScanner.js'),'utf8'),{format:'cjs'}).code,{
    module,exports:module.exports,document:{getElementById:()=>({querySelector:()=>({srcObject:{getVideoTracks:()=>[track]}})})},
    require:id=>id==='react'?react:id==='html5-qrcode'?{Html5Qrcode:Scanner,Html5QrcodeSupportedFormats:{QR_CODE:0,EAN_13:1,CODE_128:2}}:id.includes('scannerSession')?{createScannerSession}:{isSecureCameraContext:()=>true,hasMediaDevicesSupport:()=>true,listActiveCameraDevices:async()=>[{id:'rear-main',label:'Back Camera'},{id:'rear-wide',label:'Wide Camera'}]},
  });
  const render=()=>{cursor=0;hook=module.exports.useCameraScanner({scannerId:'test-scanner',enabled:true,onResult:callback});while(effects.length)effects.shift()()};
  render();return{render,instances,get hook(){return hook},setCallback:fn=>{callback=fn;render()}};
}
test('camera starts by user action; changing callbacks or flashlight never restarts the stream',async()=>{
  const h=await mount();assert.equal(h.instances.length,0);await h.hook.startScanner();h.render();assert.equal(h.instances.length,1);
  const values=[];h.setCallback(v=>values.push(v));await h.hook.handleToggleTorch();h.render();
  assert.equal(h.instances.length,1);assert.equal(h.hook.torchOn,true);h.instances[0].result('QR');assert.deepEqual(values,['QR']);
  await h.hook.stopScanner();
});
test('phone lens dropdown passes a selected physical device ID to the camera',async()=>{
  const h=await mount();await h.hook.startScanner();h.render();await h.hook.handleCameraChange({target:{value:'rear-wide'}});h.render();
  assert.equal(h.instances.length,2);assert.equal(h.instances[1].calls[0].selector,'rear-wide');await h.hook.stopScanner();
});
