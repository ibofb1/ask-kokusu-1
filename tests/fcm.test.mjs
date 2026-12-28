import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {transform} from 'esbuild'
const source=fs.readFileSync('supabase/functions/swift-handler/index.ts','utf8')
const start=source.indexOf('// Firebase HTTP v1.')
const end=source.indexOf('async function deliver(admin',start)
const code=(await transform(source.slice(start,end)+'\nexport {deliverFcm}',{loader:'ts',format:'esm'})).code
const {deliverFcm}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'))
const keyPair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
const keyData=new Uint8Array(await crypto.subtle.exportKey('pkcs8',keyPair.privateKey))
const pem='-----BEGIN PRIVATE KEY-----\n'+Buffer.from(keyData).toString('base64')+'\n-----END PRIVATE KEY-----\n'
const credential=JSON.stringify({project_id:'ask-kokusu-ibosu-2026',client_email:'test-notifier@example.invalid',private_key:pem})
let configured=false
globalThis.Deno={env:{get:name=>name==='FCM_SERVICE_ACCOUNT_JSON'&&configured?credential:undefined}}
const queryCalls=[]
const rows=[{token_hash:'test-device-hash',fcm_token:'TEST_DEVICE_FCM_TOKEN'}]
const admin={from(name){queryCalls.push(['from',name]);const chain={select(v){queryCalls.push(['select',v]);return chain},eq(k,v){queryCalls.push(['eq',k,v]);return chain},gt(k,v){queryCalls.push(['gt',k,v]);return chain},not(k,o,v){queryCalls.push(['not',k,o,v]);return chain},limit(){return Promise.resolve({data:rows,error:null})}};return chain}}
test('without credentials delivery falls back safely without any backend lookup',async()=>{
  configured=false;queryCalls.length=0
  assert.deepEqual(await deliverFcm(admin,'partner',{id:'n',couple_id:'pair'}),{fcmReady:false,fcmSent:0,fcmDevices:0})
  assert.equal(queryCalls.length,0)
})
test('FCM uses a scoped Google access token and a minimal private wake-up message',async()=>{
 configured=true;queryCalls.length=0;const fetched=[]
 const previous=globalThis.fetch;globalThis.fetch=async(url,opts)=>{
   fetched.push([url,opts])
   if(url==='https://oauth2.googleapis.com/token'){
    const jwt=opts.body.get('assertion')
    const [header,body,signature]=jwt.split('.')
    const payload=JSON.parse(Buffer.from(body,'base64url').toString())
    assert.equal(payload.scope,'https://www.googleapis.com/auth/firebase.messaging')
    assert.equal(payload.aud,url);assert.ok(payload.exp-payload.iat<=3600)
    assert.ok(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',keyPair.publicKey,Buffer.from(signature,'base64url'),new TextEncoder().encode(header+'.'+body)))
    return Response.json({access_token:'test-only-access',expires_in:3600})
   }
   assert.equal(url,'https://fcm.googleapis.com/v1/projects/ask-kokusu-ibosu-2026/messages:send')
   assert.equal(opts.headers.Authorization,'Bearer test-only-access')
   const actual=JSON.parse(opts.body)
   assert.equal(actual.message.token,rows[0].fcm_token)
   assert.deepEqual(actual.message.data,{kind:'partner-notification'})
   assert.equal(actual.message.android.priority,'HIGH')
   assert.equal(actual.message.notification,undefined)
   assert.ok(!opts.body.includes('private title')&&!opts.body.includes('private body')&&!opts.body.includes('partner-id'))
   return Response.json({name:'message-id'})
 }
 try{
  assert.deepEqual(await deliverFcm(admin,'partner-id',{id:'n',couple_id:'pair-id',title:'private title',body:'private body'}),{fcmReady:true,fcmSent:1,fcmDevices:1})
  assert.ok(queryCalls.some(c=>c[0]==='eq'&&c[1]==='user_id'&&c[2]==='partner-id'))
  assert.ok(queryCalls.some(c=>c[0]==='eq'&&c[1]==='couple_id'&&c[2]==='pair-id'))
  assert.ok(queryCalls.some(c=>c[0]==='gt'&&c[1]==='expires_at'))
  assert.equal(fetched.length,2)
 }finally{globalThis.fetch=previous}
})
