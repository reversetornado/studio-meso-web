"""python3 -I build_windows.py out.html [team.json sop.json boss-first-name]  (real names and SOP text stay outside the repo)"""
import json,re,sys,pathlib
h=pathlib.Path(__file__).parent;t=(h/'windows.html').read_text();s=(h/'studio.html').read_text()
art=s[s.index('const ART={'):];art=art[:art.index(']};')+3];t=t.replace('/*ART*/',art)
L=s.split('\n');a=next(i for i,l in enumerate(L) if l.startswith('const CRC='));z=next(i for i,l in enumerate(L) if l.startswith('const note='))
w=next(i for i,l in enumerate(L) if l.startswith('async function unzip'));c=next(i for i,l in enumerate(L) if l.startswith('const CM='))
t=t.replace('/*XL*/','\n'.join(L[a:z]+L[w:c]))
j=lambda o:json.dumps(o,ensure_ascii=False).replace('</','<\\/')
def put(k,v):
    global t;t=re.sub(r'/\*%s\*/.*?/\*END\*/'%k,lambda m:v,t,count=1,flags=re.S)
if len(sys.argv)>2:
    team=json.load(open(sys.argv[2]));sop=json.load(open(sys.argv[3]))
    put('TEAM',j(team));put('SOP',j({k:v[2] for k,v in sop['hw'].items() if len(v)>2}));put('BOSS',str(next(i for i,p in enumerate(team) if p[0].split()[0]==sys.argv[4])))
pathlib.Path(sys.argv[1]).write_text(t)
