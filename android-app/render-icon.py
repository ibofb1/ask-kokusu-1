from PIL import Image, ImageDraw, ImageFilter, ImageFont
import numpy as np
from pathlib import Path
S=3; W=512*S
Y,X=np.mgrid[0:W,0:W]; x=X/S;y=Y/S
def radial(cx,cy,rx,ry,stops):
    t=np.minimum(1,np.sqrt(((x-cx)/rx)**2+((y-cy)/ry)**2))
    return Image.fromarray(np.stack([np.interp(t,[p for p,c in stops],[c[k] for p,c in stops]).astype('uint8') for k in range(3)],axis=-1)).convert('RGBA')
def rgb(s): return tuple(bytes.fromhex(s.lstrip('#')))
def shape(img,kind,box,color,**kw):
    d=ImageDraw.Draw(img)
    getattr(d,kind)(tuple(round(n*S) for n in box),fill=color,**kw)
def ellipse(img,box,color): shape(img,'ellipse',box,color)
def poly(img,points,color): ImageDraw.Draw(img).polygon([(round(a*S),round(b*S)) for a,b in points],fill=color)
def gradellipse(img,box,stops):
    l,t,r,b=box
    mask=Image.new('L',(W,W));shape(mask,'ellipse',box,255)
    layer=radial((l+r)/2-18,(t+b)/2-20,(r-l)*.61,(b-t)*.65,[(a,rgb(c)) for a,c in stops])
    img.paste(layer,(0,0),mask)
im=radial(190,90,520,550,[(0,rgb('f9f2ff')),(.55,rgb('dec7f6')),(1,rgb('b38bdc'))])
ellipse(im,(40,40,472,472),'#e9d8f8')
# Draw shadow and familiar soft lavender body, ears and white/lilac face.
shadow=Image.new('RGBA',(W,W));ellipse(shadow,(108,376,409,447),'#7850a878');im.alpha_composite(shadow.filter(ImageFilter.GaussianBlur(13*S)))
# Tail and body
ImageDraw.Draw(im).arc((305*S,233*S,446*S,401*S),start=220,end=40,fill='#c6a7e9',width=39*S)
gradellipse(im,(145,245,368,435),[(0,'f9f1ff'),(.55,'dbc4f0'),(1,'b99bdc')])
# Ear shapes using curved rotated ovals, like Tosi's original design.
def ear(cx,mirror=False):
    ear=Image.new('RGBA',(160*S,180*S));d=ImageDraw.Draw(ear)
    d.rounded_rectangle((23*S,13*S,137*S,153*S),radius=35*S,fill='#cdb1ed')
    d.ellipse((43*S,36*S,116*S,119*S),fill='#e9a9d0')
    ear=ear.rotate(-23 if mirror else 23,resample=Image.Resampling.BICUBIC,expand=True)
    im.alpha_composite(ear,(int(cx*S-ear.width/2),int(139*S-ear.height/2)))
ear(144);ear(368,True)
gradellipse(im,(91,112,421,361),[(0,'ffffff'),(.44,'ffffff'),(.49,'e6d7f7'),(.8,'cbb2eb'),(1,'aa88d4')])
# Oval dark eyes with shiny reflections.
for cx in [193,319]:
    gradellipse(im,(cx-22,217,cx+22,277),[(0,'70548b'),(.65,'49315d'),(1,'39264c')])
    ellipse(im,(cx+3,226,cx+15,239),'white')
    ellipse(im,(cx-11,253,cx-5,260),'#b9a1d5')
for cx in [159,353]: ellipse(im,(cx-24,280,cx+24,302),'#f1b3d5')
ellipse(im,(243,280,269,297),'#9b6d9c');ellipse(im,(232,302,280,333),'#734973');ellipse(im,(237,307,275,329),'#a95e90')
# Paws and heart collar.
ellipse(im,(155,397,235,445),'#fff7ff');ellipse(im,(277,397,357,445),'#fff7ff')
shape(im,'rounded_rectangle',(213,348,299,399),'#a67bda',radius=22*S)
ellipse(im,(239,359,256,376),'white');ellipse(im,(256,359,273,376),'white');poly(im,[(240,370),(272,370),(256,387)],'white')
# Small sparkle accents.
for cx,cy,r in [(62,86,17),(446,145,12),(72,407,10)]:
    poly(im,[(cx,cy-r),(cx+r*.25,cy-r*.25),(cx+r,cy),(cx+r*.25,cy+r*.25),(cx,cy+r),(cx-r*.25,cy+r*.25),(cx-r,cy),(cx-r*.25,cy-r*.25)],'white')
im=im.resize((512,512),Image.Resampling.LANCZOS)
im.save('android-app/tosi-icon.png')
im.save('android-app/res/drawable/tosi_splash.png')
mask=Image.new('L',(2048,2048),0);ImageDraw.Draw(mask).rounded_rectangle((0,0,2047,2047),radius=440,fill=255)
im.putalpha(mask.resize(im.size,Image.Resampling.LANCZOS))
for den,size in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
 im.resize((size,size),Image.Resampling.LANCZOS).save(f'android-app/res/mipmap-{den}/ic_launcher.png')
im.save('android-app/tosi-launcher.png')
