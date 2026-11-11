import test from 'node:test';
import assert from 'node:assert/strict';
import { executeLocationDeductionBatch } from '../src/services/locationDeduction.js';
const inputs = [{productId:'a',locationId:'loc',qty:3,refDoc:'ded-1'},{productId:'b',locationId:'loc',qty:2,refDoc:'ded-1'}];
const getOnHand = async () => ({success:true,data:[{productId:'a',qty:1},{productId:'a',qty:3},{productId:'b',qty:2}]});
test('multi-product deduction submits all lines once after checking batch balances',async()=>{
 let calls=0;
 const movements=await executeLocationDeductionBatch(inputs,{getOnHand,submit:async lines=>{calls++;assert.deepEqual(lines,inputs);return {success:true,data:lines.map((line,i)=>({...line,id:String(i)}))};}});
 assert.equal(calls,1);assert.equal(movements.length,2);
});
test('one insufficient product prevents the entire deduction submission',async()=>{
 let calls=0;await assert.rejects(executeLocationDeductionBatch(inputs.map(line=>({...line,qty:3})),{getOnHand,submit:async()=>{calls++;}}),/Insufficient/);assert.equal(calls,0);
});
test('deduction rejects duplicate products, mixed locations, and fractional quantities',async()=>{
 for(const lines of [[inputs[0],inputs[0]],[inputs[0],{...inputs[1],locationId:'other'}],[{...inputs[0],qty:1.2}]]) await assert.rejects(executeLocationDeductionBatch(lines,{getOnHand,submit:()=>assert.fail()}),/unique products/);
});
test('partial backend confirmation is not reported as successful',async()=>{
 await assert.rejects(executeLocationDeductionBatch(inputs,{getOnHand,submit:async()=>({success:true,data:[{...inputs[0],id:'1'}]})}),/not fully confirmed/);
});
test('an uncertain save retries the same batch without rejecting its already-decreased balance',async()=>{
 let submitted;
 await executeLocationDeductionBatch(inputs,{checkStock:false,getOnHand:()=>assert.fail('Server resolves an idempotent retry'),submit:async lines=>{submitted=lines;return {success:true,data:lines.map((line,i)=>({...line,id:String(i)}))}}});
 assert.equal(submitted,inputs);assert.equal(submitted[0].refDoc,'ded-1');
});
