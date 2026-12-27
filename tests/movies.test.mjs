import {test} from 'node:test'
import assert from 'node:assert/strict'
import {isFilm,toMovie,manualMovie,safePoster,safeSource,searchMovies,imdbPoster,resolveSavedMoviePosters} from '../src/lib/movieSearch.js'
const val=value=>({rank:'normal',mainsnak:{datavalue:{value}}})
const movie={id:'Q13417189',labels:{tr:{value:'Yıldızlararası'},en:{value:'Interstellar'}},claims:{P31:[val({id:'Q11424'})],P577:[val({time:'+2014-11-05T00:00:00Z'})],P345:[val('tt0816692')],P136:[val({id:'Q471839'})]}}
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

test('IMDb id resolves to exact real poster image URL',()=>{
 assert.equal(toMovie(movie).poster,'https://images.metahub.space/poster/medium/tt0816692/img')
 assert.equal(safePoster(imdbPoster('tt0816692')),imdbPoster('tt0816692'))
 assert.equal(imdbPoster('tt0816692/../bad'),null)
 assert.equal(safePoster('https://images.metahub.space.evil.test/poster/medium/tt0816692/img'),null)
})
test('existing saved films dynamically get missing posters and keep other saved fields unchanged',async()=>{
 const input=[{id:'movie-1',film_key:'wikidata:Q13417189',title:'Yıldızlararası',poster_url:null,status:'watched'}]
 const fetcher=async()=>({ok:true,json:async()=>({entities:{Q13417189:movie}})})
 const covers=await resolveSavedMoviePosters(input,undefined,fetcher)
 assert.equal(covers['movie-1'].poster,imdbPoster('tt0816692'))
 assert.equal(input[0].poster_url,null)
 assert.equal(input[0].status,'watched')
})
