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
export function toMovie(entity){
 if(!entity||!isFilm(entity))return null
 const title=label(entity)
 if(!title)return null
 const years=entries(entity,'P577').map(x=>Number(x?.time?.match(/^\+?(\d{4})-/)?.[1])).filter(n=>n>=1870&&n<=2200)
 const poster=entries(entity,'P3383').find(x=>typeof x==='string'&&/\.(png|jpe?g|webp|gif)$/i.test(x))
 const original=entity.labels?.en?.value
 return {key:'wikidata:'+entity.id,title,original:original&&original!==title?original:'',year:years.length?Math.min(...years):null,genre:'',genreId:entries(entity,'P136')[0]?.id||null,poster:poster?'https://commons.wikimedia.org/wiki/Special:FilePath/'+encodeURIComponent(poster)+'?width=240':null,source:'https://www.wikidata.org/wiki/'+entity.id}
}
export const manualMovie=(title,year)=>({key:'manual:'+title.trim().toLocaleLowerCase('tr-TR').replace(/\s+/g,' ')+'|'+(year||''),title:title.trim(),year:year?Number(year):null,genre:'',poster:null,source:null})
export function safePoster(url){
 try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='commons.wikimedia.org'&&u.pathname.startsWith('/wiki/Special:FilePath/')?u.href:null}catch{return null}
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
