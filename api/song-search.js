// Only return song and artist names. No audio, previews or artwork.
export default async function search(req,res){
 if(req.method!=='GET')return res.status(405).end()
 const q=typeof req.query.q==='string'?req.query.q.trim().replace(/\s+/g,' '):''
 if(!q||q.length>150)return res.status(400).json({songs:[]})
 const params=new URLSearchParams({term:q,country:'TR',media:'music',entity:'song',limit:'25'})
 try{
  const response=await fetch('https://itunes.apple.com/search?'+params,{signal:AbortSignal.timeout(6000)})
  if(!response.ok)throw Error('catalog unavailable')
  const {results}=await response.json()
  const found=new Map()
  for(const row of results){
   const title=row.trackName?.trim(),artist=row.artistName?.trim()
   if(!title||!artist||title.length>150||artist.length>120)continue
   found.set(JSON.stringify([title,artist]).toLocaleLowerCase('tr'),{title,artist})
  }
  res.setHeader('Cache-Control','public, max-age=300, s-maxage=3600')
  return res.status(200).json({songs:[...found.values()]})
 }catch{
  return res.status(502).json({songs:[]})
 }
}
