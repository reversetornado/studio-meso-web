"""python3 -I build_windows.py out.html [team.json sop.json boss-first-name test-mail steps.json]  (real names and SOP text stay outside the repo)"""
import json,re,sys,pathlib
h=pathlib.Path(__file__).parent;t=(h/'windows.html').read_text();s=(h/'studio.html').read_text()
art=s[s.index('const ART={'):];art=art[:art.index(']};')+3];t=t.replace('/*ART*/',art)
L=s.split('\n');a=next(i for i,l in enumerate(L) if l.startswith('const CRC='));z=next(i for i,l in enumerate(L) if l.startswith('const note='))
w=next(i for i,l in enumerate(L) if l.startswith('async function unzip'));c=next(i for i,l in enumerate(L) if l.startswith('const CM='))
t=t.replace('/*XL*/','\n'.join(L[a:z]+L[w:c]))
import math;sys.setrecursionlimit(9999)
def dp(p,e):
    if len(p)<3:return p
    (x1,y1),(x2,y2)=p[0],p[-1];L=math.hypot(x2-x1,y2-y1);m=i=0
    for k in range(1,len(p)-1):
        x,y=p[k];d=abs((x2-x1)*(y1-y)-(x1-x)*(y2-y1))/L if L else math.hypot(x-x1,y-y1)
        if d>m:m,i=d,k
    return dp(p[:i+1],e)[:-1]+dp(p[i:],e) if m>e else [p[0],p[-1]]
land=[]
for f in json.load(open(h/'map/states.json')):
    g=f['geometry'];d=''
    for P in (g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]):
        r=P[0];xs=[a[0] for a in r];ys=[a[1] for a in r]
        if (max(xs)-min(xs))*(max(ys)-min(ys))<.02:continue
        n=len(r)//2;d+='M'+' '.join(f"{(x-68)*30:.0f},{(37.2-y)*33:.0f}" for x,y in dp(r[:n+1],.035)[:-1]+dp(r[n:],.035))+'z'
    land.append([f['properties']['n'],d])
j=lambda o:json.dumps(o,ensure_ascii=False).replace('</','<\\/')
def put(k,v):
    global t;t=re.sub(r'/\*%s\*/.*?/\*END\*/'%k,lambda m:v,t,count=1,flags=re.S)
put('LAND',j(land));put('CITY',j({c[0]:[round(c[2],2),round(c[3],2)] for c in json.load(open(h/'map/cities.json')) if c[1]=='India'}))
if len(sys.argv)>2:
    team=json.load(open(sys.argv[2]));sop=json.load(open(sys.argv[3]))
    put('TEAM',j(team));put('SOP',j({k:v[2] for k,v in sop['hw'].items() if len(v)>2}));put('BOSS',str(next(i for i,p in enumerate(team) if p[0].split()[0]==sys.argv[4])))
if len(sys.argv)>5:put('TM',j(sys.argv[5]))
if len(sys.argv)>6:put('SPD',open(sys.argv[6]).read().replace('</','<\\/'))
pathlib.Path(sys.argv[1]).write_text(t)
