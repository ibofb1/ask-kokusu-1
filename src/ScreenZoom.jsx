import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Minus,Plus} from 'lucide-react'
import {isAndroidApp} from './lib/couple'
import './screenZoom.css'

const key='ask:screen-percent'
const clamp=value=>Math.max(70,Math.min(200,Math.round(value/10)*10))
function initial(){
 try{return clamp(Number(localStorage.getItem(key))||100)}catch{return 100}
}
function distance([a,b]){
 return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
}
export default function ScreenZoom(){
 const [percent,setPercent]=useState(initial)
 const controls=useRef(null)
 useLayoutEffect(()=>{
  const shell=controls.current.closest('.shell')
  shell.style.zoom=String(percent/100)
  shell.style.minWidth=percent>100?'100vw':''
  try{localStorage.setItem(key,String(percent))}catch{}
  return ()=>{shell.style.zoom='';shell.style.minWidth=''}
 },[percent])

 // The installed Android shell has no built-in pinch controls. Other browsers
 // retain their native pinch and keyboard zoom without a second gesture handler.
 useEffect(()=>{
  if(!isAndroidApp())return
  let start=0
  const begin=e=>{
   start=e.touches.length===2&&!e.target.closest('iframe,.leaflet-container')?distance(e.touches):0
  }
  const move=e=>{
   if(!start||e.touches.length!==2)return
   if(e.cancelable)e.preventDefault()
   setPercent(clamp(base*distance(e.touches)/start))
  }
  const end=()=>{start=0}
  // Hold the starting scale for the whole gesture.
  const down=e=>{begin(e);base=Number(controls.current.dataset.percent)}
  let base=100
  document.addEventListener('touchstart',down,{passive:true})
  document.addEventListener('touchmove',move,{passive:false})
  document.addEventListener('touchend',end)
  document.addEventListener('touchcancel',end)
  return ()=>{
   document.removeEventListener('touchstart',down)
   document.removeEventListener('touchmove',move)
   document.removeEventListener('touchend',end)
   document.removeEventListener('touchcancel',end)
  }
 },[])
 return <div ref={controls} data-percent={percent} className="screen-zoom" role="group" aria-label="Ekran boyutu">
  <button aria-label="Uzaklaştır" disabled={percent<=70} onClick={()=>setPercent(clamp(percent-10))}><Minus size={16}/></button>
  <button title="Normal boyuta dön" aria-label={'Yüzde '+percent+', normal boyuta dön'} onClick={()=>setPercent(100)}>%{percent}</button>
  <button aria-label="Yakınlaştır" disabled={percent>=200} onClick={()=>setPercent(clamp(percent+10))}><Plus size={16}/></button>
 </div>
}
