// Public Wikidata catalog. No personal account identifiers, ratings or comments are sent to it.
const WIKI_API='https://www.wikidata.org/w/api.php'
const FILM_TYPES=new Set(['Q11424','Q24869','Q202866','Q506240','Q93204','Q226730','Q2526255','Q21191270','Q1259759','Q20443009','Q2475958'])
const NON_FILM_TYPES=new Set(['Q5398426','Q15416','Q3464665','Q482994','Q571','Q7889'])
const label=(entity)=>entity?.labels?.tr?.value||entity?.labels?.en?.value||''
const entries=(entity,prop)=>(entity?.claims?.[prop]||[]).filter(c=>c.rank!=='deprecated').map(c=>c.mainsnak?.datavalue?.value).filter(x=>x!==undefined)
export function isFilm(entity){
 const ids=entries(entity,'P31').map(x=>x?.id)
 if(ids.some(id=>FILM_TYPES.has(id)))return true
 if(ids.some(id=>NON_FILM_TYPES.has(id)))return false
 const description=(entity?.descriptions?.tr?.value||'')+' '+(entity?.descriptions?.en?.value||'')
 return /\b(?:film|movie|feature film|short film|documentary)\b|filmi|belgesel/i.test(description)&&!/film series|film festival|film studio|film company|film soundtrack|film müziği|film serisi|film festivali|film şirketi/i.test(description)&&entries(entity,'P577').length>0
}
export const imdbPoster=id=>typeof id==='string'&&/^tt\d{7,12}$/.test(id)?'https://images.metahub.space/poster/medium/'+id+'/img':null
export function posterForEntity(entity){
 const imdb=entries(entity,'P345').find(x=>imdbPoster(x))
 const commons=entries(entity,'P3383').find(x=>typeof x==='string'&&/\.(png|jpe?g|webp|gif)$/i.test(x))
 const fallback=commons?'https://commons.wikimedia.org/wiki/Special:FilePath/'+encodeURIComponent(commons)+'?width=240':null
 return {poster:imdbPoster(imdb)||fallback,fallback:imdb?fallback:null}
}
export function toMovie(entity){
 if(!entity||!isFilm(entity))return null
 const title=label(entity)
 if(!title)return null
 const years=entries(entity,'P577').map(x=>Number(x?.time?.match(/^\+?(\d{4})-/)?.[1])).filter(n=>n>=1870&&n<=2200)
 const artwork=posterForEntity(entity)
 const original=entity.labels?.en?.value
 return {key:'wikidata:'+entity.id,title,original:original&&original!==title?original:'',year:years.length?Math.min(...years):null,genre:'',genreId:entries(entity,'P136')[0]?.id||null,poster:artwork.poster,posterFallback:artwork.fallback,source:'https://www.wikidata.org/wiki/'+entity.id}
}
export const manualMovie=(title,year)=>({key:'manual:'+title.trim().toLocaleLowerCase('tr-TR').replace(/\s+/g,' ')+'|'+(year||''),title:title.trim(),year:year?Number(year):null,genre:'',poster:null,source:null})
export function safePoster(url){
 try{
  const u=new URL(url)
  if(u.protocol!=='https:'||u.username||u.password||u.port)return null
  if(u.hostname==='images.metahub.space'&&/^\/poster\/(?:small|medium|large)\/tt\d{7,12}\/img$/.test(u.pathname))return u.origin+u.pathname
  if(u.hostname==='commons.wikimedia.org'&&u.pathname.startsWith('/wiki/Special:FilePath/'))return u.href
  return null
 }catch{return null}
}
export function safeSource(url){
 try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='www.wikidata.org'&&/^\/wiki\/Q\d+$/.test(u.pathname)?u.href:null}catch{return null}
}
async function api(params,signal,fetcher){
 const url=new URL(WIKI_API)
 url.search=new URLSearchParams({...params,format:'json',origin:'*'}).toString()
 const response=await fetcher(url,{signal,credentials:'omit',headers:{Accept:'application/json'}})
 if(!response.ok)throw new Error('Film kataloğuna şu anda ulaşılamıyor.')
 const data=await response.json()
 if(data.error)throw new Error('Film kataloğuna şu anda ulaşılamıyor.')
 return data
}
export async function searchMovies(query,signal,fetcher=fetch){
 const search=query.trim().slice(0,120)
 if(search.length<2)return []
 const searches=await Promise.allSettled(['tr','en'].map(language=>api({action:'wbsearchentities',search,language,uselang:language,type:'item',limit:'20'},signal,fetcher)))
 if(signal?.aborted)throw new DOMException('Aborted','AbortError')
 if(searches.every(x=>x.status==='rejected'))throw new Error('Film kataloğuna şu anda ulaşılamıyor.')
 const ids=[...new Set(searches.flatMap(x=>x.status==='fulfilled'?(x.value.search||[]).map(r=>r.id):[]))].filter(id=>/^Q\d+$/.test(id)).slice(0,35)
 if(!ids.length)return []
 const response=await api({action:'wbgetentities',ids:ids.join('|'),props:'labels|descriptions|claims',languages:'tr|en'},signal,fetcher)
 const films=ids.map(id=>toMovie(response.entities?.[id])).filter(Boolean)
 const genres=[...new Set(films.map(x=>x.genreId).filter(id=>/^Q\d+$/.test(id||'')))].slice(0,35)
 if(genres.length){
  try{const metadata=await api({action:'wbgetentities',ids:genres.join('|'),props:'labels',languages:'tr|en'},signal,fetcher);for(const f of films)f.genre=label(metadata.entities?.[f.genreId])}
  catch(e){if(signal?.aborted)throw e}
 }
 return films
}


const folded=value=>(value||'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[^\p{L}\p{N}]+/gu,'').trim()
/** Resolve cover art for older entries without writing anything to the shared database. */
export async function resolveSavedMoviePosters(movies,signal,fetcher=fetch){
 const missing=movies.filter(m=>!safePoster(m.poster_url))
 const byId=new Map()
 const manual=[]
 for(const m of missing){
  const id=m.film_key?.match(/^wikidata:(Q\d+)$/)?.[1]
  if(id){if(!byId.has(id))byId.set(id,[]);byId.get(id).push(m.id)}
  else manual.push(m)
 }
 const result={}
 const ids=[...byId.keys()]
 for(let i=0;i<ids.length;i+=40){
  if(signal?.aborted)throw new DOMException('Aborted','AbortError')
  const data=await api({action:'wbgetentities',ids:ids.slice(i,i+40).join('|'),props:'claims'},signal,fetcher)
  for(const id of ids.slice(i,i+40)){
   const {poster,fallback}=posterForEntity(data.entities?.[id])
   if(poster)for(const movieId of byId.get(id))result[movieId]={poster,fallback}
  }
 }
 // Match manually entered titles only when the catalog has an unambiguous title/year match.
 for(let i=0;i<manual.length;i+=3){
  await Promise.allSettled(manual.slice(i,i+3).map(async m=>{
   if(signal?.aborted)return
   const matches=(await searchMovies(m.title,signal,fetcher)).filter(f=>folded(f.title)===folded(m.title)||folded(f.original)===folded(m.title)).filter(f=>!m.release_year||f.year===m.release_year)
   if(matches.length===1&&matches[0].poster)result[m.id]={poster:matches[0].poster,fallback:matches[0].posterFallback}
  }))
 }
 if(signal?.aborted)throw new DOMException('Aborted','AbortError')
 return result
}
