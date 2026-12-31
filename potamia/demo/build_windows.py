"""python3 -I build_windows.py out.html [team.json sop.json boss-first-name test-mail steps.json logo.json]
windows.html is the one source and runs as it is with sample names. This only puts the private parts in; they stay outside the repo."""
import json,re,sys,pathlib
t=(pathlib.Path(__file__).parent/'windows.html').read_text();a=sys.argv
j=lambda o:json.dumps(o,ensure_ascii=False).replace('</','<\\/')
def put(k,v):
    global t;t,n=re.subn(r'/\*%s\*/.*?/\*END\*/'%k,lambda m:v,t,count=1,flags=re.S);assert n,k
if len(a)>2:
    team,sop=(json.load(open(f)) for f in a[2:4])
    put('TEAM',j(team));put('SOP',j({k:v[2] for k,v in sop['hw'].items() if len(v)>2}));put('BOSS',str(next(i for i,p in enumerate(team) if p[0].split()[0]==a[4])));put('PTS','1')
if len(a)>5:put('TM',j(a[5]))
if len(a)>6:put('SPD',open(a[6]).read().replace('</','<\\/'))
if len(a)>7:put('LOGO',open(a[7]).read())
if len(a)>8:put('COF',j(json.load(open(a[8]))))
pathlib.Path(a[1]).write_text(t)
