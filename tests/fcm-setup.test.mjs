import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {transform} from 'esbuild'
let handler,state='ready',saved=true,googleOkay=true,oauthFailure=null,fcmFailure=null
const calls=[],googleCalls=[]
const code='a'.repeat(64),project='ask-kokusu-ibosu-2026'
const fakeKey='AIza'+'a'.repeat(35)
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify'])
const data=Buffer.from(await crypto.subtle.exportKey('pkcs8',pair.privateKey)).toString('base64')
const sa={type:'service_account',project_id:project,client_email:'ask-kokusu-notifier@'+project+'.iam.gserviceaccount.com',private_key_id:'a'.repeat(40),private_key:'-----BEGIN PRIVATE KEY-----\n'+data+'\n-----END PRIVATE KEY-----',token_uri:'https://untrusted.invalid'}
globalThis.__setupClient=()=>({rpc:async(name,args)=>{calls.push({name,args});return {data:name==='ask_fcm_setup_save'?saved:state,error:null}}})
globalThis.__setupFetch=async(url,options)=>{
 googleCalls.push({url,options})
 if(url.includes('oauth2')&&oauthFailure)return new Response(JSON.stringify(oauthFailure),{status:400})
 if(url.includes('fcm.googleapis')&&fcmFailure)return new Response(JSON.stringify(fcmFailure),{status:403})
 return new Response(JSON.stringify(url.includes('oauth2')?{access_token:'mock-token'}:{}),{status:googleOkay?200:403})
}
globalThis.Deno={env:{get:()=>''},serve:fn=>{handler=fn}}
const source=fs.readFileSync('supabase/functions/fcm-setup/index.ts','utf8').replace(/^import .*?;\n/,'const createClient=globalThis.__setupClient; const fetch=globalThis.__setupFetch;\n')
const transformed=(await transform(source,{loader:'ts',format:'esm'})).code
await import('data:text/javascript;base64,'+Buffer.from(transformed).toString('base64'))
const send=(body,auth=code)=>handler(new Request('https://test.invalid',{method:'POST',headers:auth?{Authorization:'Bearer '+auth}:{},body:JSON.stringify(body)}))
test('missing, expired or invalid setup code cannot get status or upload',async()=>{
 calls.length=0
 assert.equal((await send({action:'status'},'')).status,401)
 assert.equal(calls.length,0)
 for(state of ['expired','invalid'])assert.equal((await send({action:'save',service:sa,api_key:fakeKey})).status,401)
})
test('completed code only confirms setup and cannot replace credential',async()=>{
 state='completed'
 assert.deepEqual(await (await send({action:'status'})).json(),{state:'completed'})
 assert.equal((await send({action:'save',service:sa,api_key:fakeKey})).status,409)
})
test('wrong project or bad key stops before Google',async()=>{
 state='ready';googleCalls.length=0
 assert.equal((await send({action:'save',service:{...sa,project_id:'unknown'},api_key:fakeKey})).status,400)
 assert.equal((await send({action:'save',service:sa,api_key:'bad'})).status,400)
 assert.equal(googleCalls.length,0)
})
test('failed Google check does not write the vault',async()=>{
 state='ready';googleOkay=false;calls.length=0
 assert.equal((await send({action:'save',service:sa,api_key:fakeKey})).status,422)
 assert.ok(!calls.some(x=>x.name==='ask_fcm_setup_save'))
})
test('verified dry-run FCM authorization saves only the restricted fields',async()=>{
 state='ready';googleOkay=true;saved=true;calls.length=0;googleCalls.length=0
 const r=await send({action:'save',service:sa,api_key:fakeKey})
 assert.deepEqual(await r.json(),{state:'completed',google_verified:true})
 assert.equal(googleCalls[0].url,'https://oauth2.googleapis.com/token')
 assert.equal(JSON.parse(googleCalls[1].options.body).validate_only,true)
 const save=calls.find(x=>x.name==='ask_fcm_setup_save')
 assert.equal(save.args.p_config.service.client_email,sa.client_email)
 assert.equal(save.args.p_config.service.token_uri,undefined)
 assert.equal(save.args.p_config.api_key,fakeKey)
 assert.notEqual(save.args.p_hash,code)
})

test('Google key propagation error is distinguished from FCM permission and does not leak Google raw messages',async()=>{
 state='ready';googleOkay=true;oauthFailure={error:'invalid_grant',error_description:'Invalid JWT Signature. NONPUBLIC-SECRET-DIAGNOSTIC'}
 calls.length=0;googleCalls.length=0
 const first=await send({action:'save',service:sa,api_key:fakeKey})
 assert.equal(first.status,422)
 const detail=await first.json()
 assert.deepEqual(detail,{error:'Google rejected the send-only credential',step:'oauth',reason:'key_not_ready',http_status:400})
 assert.ok(!calls.some(x=>x.name==='ask_fcm_setup_save'))
 oauthFailure=null;fcmFailure={error:{status:'PERMISSION_DENIED',message:'DO NOT EXPOSE THIS',details:[]}}
 const second=await send({action:'save',service:sa,api_key:fakeKey})
 assert.equal(second.status,422)
 assert.deepEqual(await second.json(),{error:'Google rejected the send-only credential',step:'fcm',reason:'permission_denied',http_status:403})
 assert.ok(!calls.some(x=>x.name==='ask_fcm_setup_save'))
 fcmFailure={error:{status:'PERMISSION_DENIED',details:[{reason:'SERVICE_DISABLED'}]}}
 const third=await send({action:'save',service:sa,api_key:fakeKey})
 assert.equal((await third.json()).reason,'service_disabled')
 oauthFailure=null;fcmFailure=null
})
