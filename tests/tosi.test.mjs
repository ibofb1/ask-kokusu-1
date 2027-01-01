import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {sections,items,itemState} from '../src/lib/tosi.js'
test('Tosi has two priced items per slot matching the server catalog',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20270102020000_pati_tasks.sql',import.meta.url),'utf8')
 for(const key in sections)assert.equal(items.filter(i=>i.slot===key).length,2)
 assert.equal(new Set(items.map(i=>i.id)).size,8)
 for(const {slot,id,price} of items){
  assert.ok(price>0)
  assert.ok(sql.includes("('"+slot+"','"+id+"',"+price+")"))
 }
})
test('Tosi only charges for new items with enough balance',()=>{
 for(const item of items){
  const shop={balance:0,owned:[],equipped:{}}
  assert.equal(itemState(shop,item),'locked')
  assert.equal(itemState({...shop,balance:item.price},item),'buy')
  shop.owned.push(item.id)
  assert.equal(itemState(shop,item),'owned')
  shop.equipped[item.slot]=item.id
  assert.equal(itemState(shop,item),'wearing')
 }
})
