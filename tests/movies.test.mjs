import {test} from 'node:test'
import assert from 'node:assert/strict'
import {isFilm,toMovie,manualMovie,safePoster,safeSource,searchMovies} from '../src/lib/movieSearch.js'
const val=value=>({rank:'normal',mainsnak:{datavalue:{value}}})
const movie={id:'Q13417189',labels:{tr:{value:'Yıldızlararası'},en:{value:'Interstellar'}},claims:{P31:[val({id:'Q11424'})],P577:[val({time:'+2014-11-05T00:00:00Z'})],P136:[val({id:'Q471839'})]}}
test('real film metadata preserves Turkish film title, original title, and year',()=>{const f=toMovie(movie);assert.equal(f.title,'Yıldızlararası');assert.equal(f.original,'Interstellar');assert.equal(f.year,2014);assert.equal(f.key,'wikidata:Q13417189')})
test('non-film entities excluded',()=>assert.equal(isFilm({claims:{P31:[val({id:'Q5'})]},descriptions:{en:{value:'physicist'}}}),false))
test('manual movie keys normalize casing and spacing',()=>assert.equal(manualMovie('  Film  Adı  ',2024).key,'manual:film adı|2024'))
test('only known source and poster URLs accepted',()=>{assert.equal(safePoster('https://example.com/poster.png'),null);assert.equal(safeSource('javascript:alert(1)'),null);assert.equal(safeSource('https://www.wikidata.org/wiki/Q13417189'),'https://www.wikidata.org/wiki/Q13417189')})
test('search merges duplicates from two languages and excludes nonfilms',async()=>{
 const fetcher=async(url)=>{
  const action=url.searchParams.get('action')
  if(action==='wbsearchentities')return {ok:true,json:async()=>({search:[{id:'Q13417189'},{id:'Q5'}]})}
  if(url.searchParams.get('props')==='labels')return {ok:true,json:async()=>({entities:{Q471839:{labels:{tr:{value:'bilimkurgu'}}}}})}
  return {ok:true,json:async()=>({entities:{Q13417189:movie,Q5:{id:'Q5',labels:{tr:{value:'insan'}},claims:{P31:[val({id:'Q5'})]}}}})}
 }
 const results=await searchMovies('Interstellar',undefined,fetcher);assert.equal(results.length,1);assert.equal(results[0].genre,'bilimkurgu')
})
