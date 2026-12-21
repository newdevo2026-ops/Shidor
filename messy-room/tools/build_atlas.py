"""Packs the sprites of each assets/<folder>/ into one picture, assets/atlas/<folder>.webp,
and writes their places into index.html (const AT). Run from messy-room/ after adding sprites."""
import json,os,re
from PIL import Image
SKIP={'rooms','atlas'}
WIDTH,GAP=2880,4
at={}
os.makedirs('assets/atlas',exist_ok=True)
for f in sorted(os.listdir('assets')):
    if f in SKIP or not os.path.isdir('assets/'+f):continue
    ims=[(n[:-5],Image.open(f'assets/{f}/{n}').convert('RGBA')) for n in sorted(os.listdir('assets/'+f)) if n.endswith('.webp')]
    ims.sort(key=lambda t:-t[1].height)
    x=y=rowh=0;pos={}
    for n,im in ims:
        if x+im.width>WIDTH:x,y,rowh=0,y+rowh+GAP,0
        pos[n]=(x,y);x+=im.width+GAP;rowh=max(rowh,im.height)
    sheet=Image.new('RGBA',(WIDTH,y+rowh))
    for n,im in ims:sheet.paste(im,pos[n])
    sheet.save(f'assets/atlas/{f}.webp','WEBP',quality=92,method=6)
    for n,p in pos.items():at[f'{f}/{n}']=list(p)
    print(f,len(ims),sheet.size,os.path.getsize(f'assets/atlas/{f}.webp')//1024,'K')
s=open('index.html').read()
line='const AT='+json.dumps(at,separators=(',',':'))+';'
s,k=re.subn(r'^const AT=\{.*\};$',lambda m:line,s,flags=re.M)
assert k==1,'const AT line not found'
open('index.html','w').write(s)
