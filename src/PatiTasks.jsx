import React,{useState} from 'react'
import {Check,Gift} from 'lucide-react'

export const rewards={
 Günlük:[
  ['login','Uygulamayı aç',2],['miss','Seni Özledim gönder',2],
  ['feed','Tosi’yi besle',2],['love','Tosi’ye sevgi göster',1],
  ['song','Günün şarkısını aç',1],['sleep','Tosi’yi uyut',1],
  ['plan','Ortak bir plan ekle',3]
 ],
 Ortak:[
  ['pair','İkiniz de giriş yapın',5],['duet','İkiniz de günün şarkısını açın',3],
  ['care','İkiniz de Tosi’ye sevgi gösterin',4],
  ['photo','Özel Date’e fotoğraf ekleyin',10],
  ['movie','İzlediğiniz aynı filme puan verin',10]
 ],
 Özel:[
  ['all','İkiniz de tüm günlük görevleri bitirin',15],
  ['week','7 gün üst üste birlikte giriş yapın',25],
  ['month','30 gün üst üste birlikte giriş yapın',100],
  ['meet','Kavuşma gününüzde uygulamayı açın',50]
 ]
}
export default function PatiTasks({shop,uid,earn}){
 const [group,select]=useState('Günlük')
 const [pending,setPending]=useState(false)
 const [error,setError]=useState('')
 const done=shop?.done||{}
 const streak=shop?.streak||0
 const sunday=shop?.task_day&&new Date(shop.task_day+'T12:00:00Z').getUTCDay()===0
 const list=rewards[group]
 const key=id=>group==='Günlük'?uid+':'+id:id
 async function open(){
  setError('');setPending(true)
  const ok=await earn('chest')
  if(!ok)setError('Sandık açılamadı. Tekrar dene.')
  setPending(false)
 }
 return <div className="pati-tasks">
  <div className="tosi-tabs">{Object.keys(rewards).map(label=><button key={label} aria-pressed={group===label} onClick={()=>select(label)}>{label}</button>)}</div>
  {!shop?.task_day?<p>Görevler yükleniyor…</p>:<>
  <div className="pati-progress"><b>{group==='Günlük'?'Bugünkü görevlerin':group==='Ortak'?'Bugün birlikte':'Ortak giriş serisi'}</b>
  <strong>{group==='Özel'?streak+' gün':list.filter(([id])=>done[key(id)]).length+' / '+list.length}</strong></div>
  {list.map(([id,label,amount])=><div key={id} className={'pati-task'+(done[key(id)]?' complete':'')}>
   <i>{done[key(id)]&&<Check size={14} aria-label="Tamamlandı"/>}</i><span>{label}</span><b>+{amount} Pati</b></div>)}
  {group==='Özel'&&<div className="pati-gift"><Gift size={27}/><div><b>Pazar sandığı</b>
   <p>{done.chest?(done.chest==='gold'?'Altın kapüşonlu sizin!':done.chest+' Pati kazandınız!'):'5–30 Pati veya özel altın kapüşonlu'}</p></div>
   {!done.chest&&sunday&&<button className="primary" disabled={pending} onClick={open}>Aç</button>}</div>}
  <p aria-live="polite">{error||(group==='Günlük'?'Her biriniz günde bir kez kazanabilirsiniz.':group==='Ortak'?'Her ödül günde bir kez ortak kasaya eklenir.':'Seri ödülleri her 7 ve 30 günde bir verilir.')} Günler Türkiye saatiyle 00.00’da yenilenir.</p>
  </>}
 </div>
}
