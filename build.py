import json,glob,os
from PIL import Image,ImageDraw
s=open('/mnt/user-data/outputs/artifacts/d20388d2-ab69-4e38-a972-e9a46f4dbad3/index.html').read()
def rep(a,b):
    global s
    assert s.count(a)==1,a; s=s.replace(a,b)
rep('</head>','<link rel="manifest" href="manifest.webmanifest">\n<link rel="apple-touch-icon" href="icon-180.png">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="theme-color" content="#0E0E10">\n</head>')
rep('<script>\nconst SRC','<script src="config.js"></script>\n<script src="sync.js"></script>\n<script>\nconst SRC')
rep('imgDraft="/_blob/"+r.id','imgDraft=r.id')
rep(r'/^\/_blob\/[0-9a-f]+$/',r'/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+\/=]+$/')
rep('<button class="lnk" data-a="sheet" data-id="src">Code source</button>','')
rep('const OK="Synchronisé sur tous tes appareils"','const OK=""')
open('index.html','w').write(s)
data={c:[{'id':os.path.basename(f)[:-5],**json.load(open(f))} for f in sorted(glob.glob(f'/mnt/user-data/outputs/db/{c}/*.json'))] for c in ['folders','decks','cards','pre']}
json.dump(data,open('../sauvegarde.json','w'),ensure_ascii=False)
print('blobs',json.dumps(data).count('/_blob/'))
for n in (180,192,512):
    im=Image.new('RGB',(n,n),'#0E0E10');d=ImageDraw.Draw(im);u=n/100
    d.rounded_rectangle([30*u,20*u,78*u,66*u],8*u,fill='#22405B')
    d.rounded_rectangle([22*u,32*u,70*u,80*u],8*u,fill='#86C3F7')
    for y,w in ((46,30),(58,22)): d.rounded_rectangle([31*u,y*u,(31+w)*u,(y+5)*u],2*u,fill='#0F3558')
    im.save(f'icon-{n}.png')
json.dump({"name":"Fiches de révision","short_name":"Fiches","start_url":"./","scope":"./","display":"standalone","background_color":"#0E0E10","theme_color":"#0E0E10","icons":[{"src":f"icon-{n}.png","sizes":f"{n}x{n}","type":"image/png"} for n in (192,512)]},open('manifest.webmanifest','w'),ensure_ascii=False)
