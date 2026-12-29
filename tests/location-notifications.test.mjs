import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {transform} from 'esbuild'
let handler,authenticated=false,membership=true
const calls=[]
const user='00000000-0000-0000-0000-000000000123'
const couple='00000000-0000-0000-0000-000000000456'
const share='00000000-0000-0000-0000-000000000789'
const token='a'.repeat(64)
const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex')
globalThis.__locationClient=()=>({auth:{getUser:async()=>({data:{user:authenticated?{id:user}:null},error:authenticated?null:{}})},rpc:async(name,args)=>{calls.push({name,args});return {data:membership,error:null}}})
globalThis.Deno={env:{get:()=>''},serve:fn=>{handler=fn}}
const source=fs.readFileSync('supabase/functions/android-location/index.ts','utf8').replace(/^import .*?;\n/,'const createClient=globalThis.__locationClient;\n')
const code=(await transform(source,{loader:'ts',format:'esm'})).code
await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const send=(body,auth='')=>handler(new Request('https://test.invalid',{method:'POST',headers:auth?{Authorization:'Bearer '+auth}:{},body:JSON.stringify(body)}))
test('starting a background share needs authenticated account and uses verified user rather than supplied user ID',async()=>{
 calls.length=0;authenticated=false
 assert.equal((await send({action:'start',token,couple_id:couple,share_id:share})).status,401)
 assert.equal(calls.length,0)
 authenticated=true;membership=true
 assert.equal((await send({action:'start',token,couple_id:couple,share_id:share,user_id:'wrong'},'test-session')).status,200)
 assert.deepEqual(calls.pop(),{name:'start_android_location',args:{p_user:user,p_couple:couple,p_share:share,p_hash:hash}})
 membership=false
 assert.equal((await send({action:'start',token,couple_id:couple,share_id:share},'test-session')).status,403)
})
test('location update validates finite bounds and only passes hashed session capability',async()=>{
 calls.length=0;membership=true
 assert.equal((await send({action:'update',token,latitude:91,longitude:0,accuracy:1})).status,400)
 assert.equal((await send({action:'update',token:'bad',latitude:1,longitude:2,accuracy:3})).status,401)
 assert.equal(calls.length,0)
 assert.equal((await send({action:'update',token,latitude:1,longitude:2,accuracy:3})).status,200)
 assert.deepEqual(calls.pop(),{name:'update_android_location',args:{p_hash:hash,p_lat:1,p_lon:2,p_accuracy:3}})
 membership=false
 assert.equal((await send({action:'update',token,latitude:1,longitude:2,accuracy:3})).status,410)
 assert.equal((await send({action:'stop',token})).status,200)
 assert.deepEqual(calls.pop(),{name:'stop_android_location',args:{p_hash:hash}})
})
