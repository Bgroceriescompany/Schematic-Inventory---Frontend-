import test from 'node:test';
import assert from 'node:assert/strict';
import { deductionStockAt, deductionSourceOptions, withDeductionBalance } from '../src/utils/deductionSelection.js';
const locations = [{id:'a',code:'WH-01'}, {id:'b',code:'SR-01'}, {id:'c',code:'STORE-01'}];
const rows = [{productId:'p1',locationId:'a',qty:2},{productId:'p1',locationId:'a',qty:3},{productId:'p2',locationId:'b',qty:10},{productId:'p1',locationId:'c',qty:4}];
test('deduct picker lists only stocked permitted sources for the selected product', () => {
  assert.deepEqual(deductionSourceOptions(locations,rows,'p1',loc=>loc.id!=='c').map(loc=>loc.id),['a']);
  assert.deepEqual(deductionSourceOptions(locations,rows,'p2',()=>true).map(loc=>loc.id),['b']);
  assert.deepEqual(deductionSourceOptions(locations,rows,null,()=>true),[]);
});
test('deduction balances are location-specific and preserve explicit product choice', () => {
  const product = {id:'p1',name:'First',onHand:999,stockQty:999};
  assert.equal(deductionStockAt(rows,locations[0],'p1'),5);
  assert.equal(withDeductionBalance(product,rows,locations[0]).onHand,5);
  assert.equal(withDeductionBalance(product,rows,locations[1]).id,'p1');
  assert.equal(withDeductionBalance(product,rows,locations[1]).onHand,0);
  assert.equal(withDeductionBalance(product,rows,null).stockQty,0);
});
test('location code matching supports ledger rows without a location ID', () => {
  assert.equal(deductionStockAt([{productId:1,locationCode:' wh-01 ',qty:7}],locations[0],'1'),7);
});
