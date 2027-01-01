"""Packs the Julia run's CSVs into one compact JSON for the web page."""
import csv, json, os, math, statistics as st
C=os.environ.get('GSMOUT','/root/claude-science-work/claude-042486f3/.cache/gsm_out'); M='full'
rows=lambda n:list(csv.DictReader(open(f'{C}/{n}_{M}.csv')))
beams={int(r['beam']):{'particle':r['particle'],'energy':float(r['energy']),'let':round(float(r['LET']),2)} for r in rows('beams')}
surv=rows('survival'); curv=rows('curves'); cells=rows('cells'); dose=rows('celldose')
R=sorted({float(r['radius']) for r in surv}); D=sorted({float(r['dose']) for r in surv}); B=sorted(beams)
key=lambda r:(float(r['radius']),int(r['beam']),float(r['dose']))
def agg(rs,f):
    v=[f(r) for r in rs]; m=sum(v)/len(v)
    return [round(m,4), round(st.stdev(v),4) if len(v)>1 else 0.0]
S={}
for r in surv: S.setdefault(key(r),[]).append(r)
survival={f'{k[0]:g}|{k[1]}|{k[2]:g}':{
    'n0':int(v[0]['n0']),'sp':agg(v,lambda r:float(r['sp_mean'])),'sf':agg(v,lambda r:float(r['sf_clono'])),
    'dose':[round(float(v[0]['dose_mean']),3),round(float(v[0]['dose_sd']),3)],
    'x':agg(v,lambda r:float(r['x_mean'])),'y':agg(v,lambda r:float(r['y_mean']))} for k,v in S.items()}
T=sorted({int(float(r['time'])) for r in curv})
Cv={}
for r in curv: Cv.setdefault(key(r),{}).setdefault(int(float(r['time'])),[]).append(int(r['n']))
curves={f'{k[0]:g}|{k[1]}|{k[2]:g}':{'t':T,'mean':[round(sum(v[t])/len(v[t]),1) for t in T],
        'lo':[min(v[t]) for t in T],'hi':[max(v[t]) for t in T]} for k,v in Cv.items()}
lat={}
for r in R:
    L=list(csv.DictReader(open(f'{C}/lattice_{M}_{int(r)}.csv')))
    zs=[float(x['z']) for x in L if x['cell']=='1']; zm=st.median(zs)
    sl=[x for x in L if abs(float(x['z'])-zm)<=7.5 and x['cell']=='1']
    sl.sort(key=lambda x:(float(x['y']),float(x['x'])))
    lat[f'{r:g}']={'x':[round(float(x['x'])) for x in sl],'y':[round(float(x['y'])) for x in sl],
                   'o2':[round(float(x['O']),2) for x in sl],'site':[int(x['site']) for x in sl]}
idx={f'{r:g}':{s:i for i,s in enumerate(lat[f'{r:g}']['site'])} for r in R}
F={}
for r in cells:
    rad=f"{float(r['radius']):g}"; F.setdefault((rad,int(r['beam']),f"{float(r['dose']):g}",int(float(r['time']))),{})[int(r['site'])]=r['state']
frames={}
for (rad,b,d,t),m in F.items():
    n=len(lat[rad]['site']); s=['0']*n
    for site,v in m.items():
        i=idx[rad].get(site)
        if i is not None: s[i]=v
    frames.setdefault(f'{rad}|{b}|{d}',{})[t]=''.join(s)
hist={}
for r in dose:
    hist.setdefault((f"{float(r['radius']):g}",int(r['beam']),f"{float(r['dose']):g}"),[]).append(float(r['celldose']))
dh={}
for k,v in hist.items():
    lo,hi=min(v),max(v); nb=24; w=(hi-lo)/nb or 1
    h=[0]*nb
    for x in v: h[min(nb-1,int((x-lo)/w))]+=1
    dh['|'.join(map(str,k))]={'lo':round(lo,3),'w':round(w,4),'h':h}
out={'beams':beams,'radii':R,'doses':D,'beamIds':B,'survival':survival,'curves':curves,
     'lattice':lat,'frames':frames,'snapTimes':sorted({t for f in frames.values() for t in f}),'doseHist':dh}
os.makedirs('/home/claude/explorer/site',exist_ok=True)
json.dump(out,open('/home/claude/explorer/site/gsm2_results.json','w'),separators=(',',':'))
print('conditions',len(survival),'frames',len(frames),'size MB',round(os.path.getsize('/home/claude/explorer/site/gsm2_results.json')/1e6,2))
print('LET',{b:beams[b]['let'] for b in B})
for r in R: print('R',r,'slice cells',len(lat[f'{r:g}']['site']))
