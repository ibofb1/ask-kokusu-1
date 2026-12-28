import React from 'react'
import {Smartphone} from 'lucide-react'
import {isAndroidApp,isAppleMobile,isStandalone} from './lib/couple'
export default function InstallHint(){
 if(isAndroidApp()||isStandalone())return null
 const apple=isAppleMobile(),android=/Android/i.test(navigator.userAgent)
 if(!apple&&!android)return null
 return <div className="install-hint"><Smartphone size={21}/><div><b>{apple?'iPhone’a Aşk Kokusu’nu yükle':'Aşk Kokusu’nu ana ekranına yükle'}</b><p>{apple?'Safari’de Paylaş → Ana Ekrana Ekle → Web Uygulaması Olarak Aç. Ardından Tosi simgesinden aç ve Bildirimleri Aç’a dokun (iOS 16.4 veya üzeri).':'Chrome menüsünden Ana ekrana ekle / Uygulamayı yükle. Ana ekrandaki Tosi simgesinden açıp bildirimlere izin ver.'}</p></div></div>
}
