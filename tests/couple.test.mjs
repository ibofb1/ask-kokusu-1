import {build} from 'esbuild'
import {test} from 'node:test'
import assert from 'node:assert/strict'
const result=await build({entryPoints:['src/lib/couple.js'],bundle:true,write:false,format:'esm',platform:'node',define:{'import.meta.env.VITE_SUPABASE_URL':'undefined','import.meta.env.VITE_SUPABASE_ANON_KEY':'undefined'}})
const {dateParts,petStats,timeLeft,fromBase64,localDate}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'))
test('no date means no active countdown',()=>assert.equal(dateParts('',0),null))
test('countdown uses Istanbul midnight and clamps at zero',()=>{assert.deepEqual(dateParts('2027-01-02',Date.parse('2027-01-01T20:00:00Z')),{ms:3600000,days:0,hours:1,minutes:0,seconds:0});assert.equal(dateParts('2027-01-02',Date.parse('2027-01-03T00:00:00Z')).ms,0)})
test('hunger increases and happiness decreases with time',()=>{const pet={hunger_level:0,happiness:100,last_fed_at:'2026-12-27T15:00:00Z'};assert.deepEqual(petStats(pet,Date.parse('2026-12-27T17:00:00Z')),{hunger:10,happiness:94,fullness:90});assert.equal(petStats(pet,Date.parse('2027-01-02T00:00:00Z')).hunger,100)})
test('cooldown display converts remaining seconds',()=>assert.equal(timeLeft(61000),'1 dk 01 sn'))
test('base64url decodes without padding',()=>assert.deepEqual([...fromBase64('AQIDBA')],[1,2,3,4]))
test('local calendar date uses Istanbul timezone',()=>assert.equal(localDate(Date.parse('2026-12-27T22:00:00Z')),'2026-12-28'))
