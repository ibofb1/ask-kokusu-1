import test from 'node:test'
import assert from 'node:assert/strict'
import search from '../api/song-search.js'

function request(q){
 return search({method:'GET',query:{q}},{
  setHeader(){},status(code){this.code=code;return this},
  json(data){return {code:this.code,...data}}
 })
}

test('search accepts arbitrary songs and only exposes unique title and artist pairs',async t=>{
 const row={trackName:'Cambaz',artistName:'mor ve ötesi',previewUrl:'unused'}
 t.mock.method(globalThis,'fetch',async url=>{
  assert.equal(new URL(url).searchParams.get('term'),'mor ve ötesi & Cambaz')
  return Response.json({results:[row,row,{}, {trackName:'Cambaz',artistName:'Başka'}]})
 })
 assert.deepEqual(await request('mor ve ötesi & Cambaz'),{code:200,songs:[
  {title:'Cambaz',artist:'mor ve ötesi'},{title:'Cambaz',artist:'Başka'}
 ]})
})
test('invalid requests and catalog outages are handled separately',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error()})
 assert.equal((await request('  ')).code,400)
 assert.equal((await request('unknown')).code,502)
})
