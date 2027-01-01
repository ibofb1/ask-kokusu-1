import PatiTasks from './PatiTasks'
import React,{useState,useId} from 'react'
import {Store,Coins,ArrowLeft,RotateCcw,Check} from 'lucide-react'
import {items,sections,itemState} from './lib/tosi'
import './tosi.css'

// Masks follow the outline of the black outfit on the 1199 × 1312 starter image.
const gold={slot:'top',id:'gold',name:'Altın kapüşonlu',color:'#e6a936'}
const catalog=[...items,gold]
const masks={
 top:'M350 526 Q510 509 603 586 Q698 516 844 527 L861 575 L1000 590 L890 635 Q822 668 843 744 L800 823 L390 823 L316 742 Q350 679 278 634 L190 596 L337 568Z',
 bottom:'M389 821 Q600 835 810 818 L810 930 Q715 965 600 965 L576 940 L562 964 Q450 969 346 925Z',
 shoes:'M254 1094 L414 1098 Q457 1096 480 1126 Q515 1128 524 1111 L600 1190 L640 1112 Q663 1131 694 1125 Q722 1084 795 1104 L887 1110 L907 1300 H252Z'
}
const crops={top:'200 500 800 360',bottom:'290 780 620 240',shoes:'240 1060 700 240',extra:'180 0 840 590'}
function Tosi({look={},crop}){
 const uid='t'+useId().replace(/:/g,'')
 return <svg className="tosi-art" viewBox={crops[crop]||'0 0 1199 1312'} role="img" aria-label="Tosi">
 <defs><image id={uid} href="/tosi.webp" width="1199" height="1312"/></defs>
 <use href={'#'+uid}/>
 {Object.entries(masks).map(([key,path])=>{
   const item=catalog.find(i=>i.id===look[key])
   if(!item)return null
   const id=uid+key
   return <g key={key}>
    <defs><clipPath id={id}><path d={path}/></clipPath>
     <filter id={id+'f'} colorInterpolationFilters="sRGB">
      <feComponentTransfer>{['R','G','B'].map((channel,index)=>{
       const Channel='feFunc'+channel
       const value=parseInt(item.color.slice(index*2+1,index*2+3),16)/255
       return <Channel key={channel} type="linear" slope="2.3" intercept={value-0.27}/>
      })}</feComponentTransfer>
     </filter></defs>
     <g clipPath={'url(#'+id+')'}><use href={'#'+uid} filter={'url(#'+id+'f)'}/></g>
   </g>
 })}
 {look.extra==='bow'&&<g transform="translate(836 155) rotate(24)" stroke="#ac427b" strokeWidth="6">
 <path fill="#fa90bc" d="M0 0Q-183 -167 -126 72Q-94 101 0 0Q180 -156 132 71Q91 103 0 0"/><rect x="-32" y="-36" width="64" height="72" rx="22" fill="#ffb8d6"/></g>}
 {look.extra==='glasses'&&<g stroke="#4c285d" strokeWidth="15" fill="none"><circle cx="474" cy="364" r="104"/><circle cx="737" cy="364" r="104"/><path d="M578 360 Q606 341 633 360 M370 347L288 307 M841 347L923 307"/></g>}
 </svg>
}
export function Pet({pet,stats,shop}){
 return <div className={'tosi-scene'+(pet?.sleeping?' asleep':'')}><Tosi look={shop?.equipped}/>
 <span>{pet?.sleeping?'Zzz…':stats.hunger>=55?'Biraz acıktım 🥺':'Çok mutluyum! 💜'}</span></div>
}
const actions={loading:'Yükleniyor…',wearing:'Çıkar',owned:'Giydir',buy:'Satın al ve giydir',locked:'Bakiye yetersiz'}
export function TosiRoom({shop,dress,uid,earn,children}){
 const [tasks,setTasks]=useState(false)
 const [open,setOpen]=useState(false),[slot,setSlot]=useState('top'),[preview,setPreview]=useState({})
 const [busy,setBusy]=useState(false),[msg,setMsg]=useState('')
 const look={...shop?.equipped,...preview}
 const selected=catalog.find(i=>i.id===look[slot])
 const state=selected&&itemState(shop,selected)
 async function apply(){
  if(busy||!selected||!['buy','owned','wearing'].includes(state))return
  setBusy(true)
  try{
   await dress(slot,state==='wearing'?'':selected.id,state==='buy')
   setPreview({});setMsg('Tosi’nin kombini güncellendi.')
  }catch{setMsg('İşlem yapılamadı. Bakiyenizi ve bağlantınızı kontrol edin.')}
  finally{setBusy(false)}
 }
 if(!open)return <><div className="tosi-head"><h2>Tosi</h2><button className="primary" onClick={()=>setOpen(true)}><Store size={17}/>Mağaza</button></div>{children}</>
 return <div className="tosi-shop">
 <div className="tosi-head"><button className="subtle" disabled={busy} onClick={()=>{setPreview({});setMsg('');setTasks(false);setOpen(false)}}><ArrowLeft size={16}/>Tosi</button>
 <h2>Mağaza</h2><b className="tosi-coins" aria-label="Ortak bakiye"><Coins size={18}/>{shop?.balance??'…'} Pati</b></div>
 <div className="shop-nav"><button disabled={busy} aria-pressed={!tasks} onClick={()=>setTasks(false)}>Kıyafetler</button><button disabled={busy} aria-pressed={tasks} onClick={()=>setTasks(true)}>Görevler</button></div>
 {tasks?<PatiTasks shop={shop} uid={uid} earn={earn}/>:<>
 <div className="tosi-scene"><Tosi look={look}/>
 {Object.keys(preview).length>0&&<button aria-label="Denemeyi sıfırla" onClick={()=>setPreview({})}><RotateCcw size={17}/></button>}</div>
 <div className="tosi-tabs">{Object.entries(sections).map(([key,label])=><button key={key} disabled={busy} aria-pressed={key===slot} onClick={()=>{setSlot(key);setMsg('')}}>{label}</button>)}</div>
 <div className="tosi-products">{catalog.filter(i=>i.slot===slot && (i!==gold||shop?.owned.includes("gold"))).map(item=>
 <button disabled={busy} key={item.id} aria-pressed={look[slot]===item.id} onClick={()=>{setPreview({[slot]:item.id});setMsg('')}}>
 <Tosi look={{[slot]:item.id}} crop={slot}/><strong>{item.name}</strong>
 <b>{item===gold?"Pazar hediyesi":<><Coins size={14}/>{item.price} Pati</>} {shop?.owned.includes(item.id)&&<Check size={15}/>}</b></button>)}</div>
 <div aria-live="polite">{selected?<button className="primary" disabled={busy||['locked','loading'].includes(state)} onClick={apply}>{busy?'Bekleyin…':actions[state]}</button>:<p>Denemek için bir ürüne dokun.</p>}
 {msg&&<p>{msg}</p>}</div></>}</div>
}
