/* GSM2 explorer: reads gsm2_results.json, produced by GSM2_Julia. No simulation runs here. */
{
const $=i=>document.getElementById(i), fmt=(v,n=2)=>v.toFixed(n);
const COL=['#8aa6ac','#8aa6ac','#0c5964','#2f8f9b','#ffd83d','#ff9f94']; // index = state code
let D=null, playing=false, timer=null;

const state={beam:1,dose:0,rad:0,t:0};
const key=(b,d,r)=>`${D.radii[r]}|${b}|${D.doses[d]}`;
const ctrl=()=>[state.beam, state.dose, state.rad];

fetch('gsm2_results.json').then(r=>r.json()).then(j=>{D=j;init()}).catch(()=>{
  $('stats').innerHTML='<p class="hint">The results file could not be loaded.</p>'});

function init(){
  $('beam').innerHTML=D.beamIds.map(b=>{const x=D.beams[b];
    return `<option value="${b}">${x.particle.replace(/^(\d+)/,'$1-')} at ${x.energy} MeV/u</option>`}).join('');
  $('dose').max=D.doses.length-1; $('radius').max=D.radii.length-1;
  $('time').max=D.snapTimes.length-1;
  $('beam').onchange=e=>{state.beam=+e.target.value;draw()};
  $('dose').oninput=e=>{state.dose=+e.target.value;draw()};
  $('radius').oninput=e=>{state.rad=+e.target.value;draw()};
  $('time').oninput=e=>{state.t=+e.target.value;stop();paint();label()};
  $('playBtn').onclick=()=>playing?stop():play();
  const ro=new ResizeObserver(()=>draw()); ro.observe($('map')); ro.observe($('lq'));
  $('prov').textContent=`Grid: ${D.beamIds.length} beams × ${D.doses.length} doses × ${D.radii.length} radii, `
    +`6 repeats each, ${Object.keys(D.survival).length} settings in all. Simulated with GSM2_Julia; `
    +`this page only displays the stored results.`;
  draw();
}
function play(){playing=true;$('playBtn').textContent='Pause';
  timer=setInterval(()=>{state.t=(state.t+1)%D.snapTimes.length;$('time').value=state.t;paint();label()},900)}
function stop(){playing=false;$('playBtn').textContent='Play';clearInterval(timer)}

function label(){$('timeOut').textContent=D.snapTimes[state.t]+' h'}

function draw(){
  const [b,d,r]=ctrl(), bm=D.beams[b];
  $('beamHint').textContent=`LET ${bm.let} keV/µm in water`;
  $('doseOut').textContent=D.doses[d]+' Gy';
  $('radOut').textContent=D.radii[r]+' µm';
  const s=D.survival[key(b,d,r)];
  $('radHint').textContent=s?`${s.n0} cells before irradiation`:'';
  $('time').max=D.snapTimes.length-1; label(); paint(); growth(); spread(); lq(); stats();
}

/* ---------- spheroid slice ---------- */
function paint(){
  const c=$('map'), L=D.lattice[String(D.radii[state.rad])], W=c.clientWidth;
  if(!W||!L)return;
  const k=Math.min(devicePixelRatio||1,2); c.width=W*k; c.height=W*k;
  const g=c.getContext('2d'); g.scale(k,k); g.clearRect(0,0,W,W);
  const xs=L.x, ys=L.y, span=2*(D.radii[state.rad]+40), sc=W/span, cx=W/2, cy=W/2;
  const f=D.frames[key(...ctrl())], st=f?f[D.snapTimes[state.t]]:null;
  const rr=Math.max(1.6,15*sc*0.52);
  for(let i=0;i<xs.length;i++){
    const code=st?+st[i]:0; if(!code)continue;
    g.fillStyle=COL[code]; g.beginPath();
    g.arc(cx+xs[i]*sc, cy+ys[i]*sc, rr, 0, 7); g.fill();
  }
  if(!st){g.fillStyle=getComputedStyle(document.body).color;g.font='15px Hanken Grotesk, sans-serif';
    g.textAlign='center';g.fillText('No spatial snapshot for this setting',W/2,W/2)}
}

/* ---------- small charts ---------- */
const ax=(sv,W,H,p)=>{sv.setAttribute('viewBox',`0 0 ${W} ${H}`);sv.innerHTML='';return p};
function growth(){
  const sv=$('growth'), W=sv.clientWidth, H=240; if(!W)return;
  const [b,d,r]=ctrl(), cur=D.curves[key(b,d,r)], ctl=D.curves[`${D.radii[r]}|0|0`];
  if(!cur)return;
  const L=54,R=12,T=14,B=28, X=t=>L+t/100*(W-L-R), all=[...cur.hi,...(ctl?ctl.hi:[])];
  const ymax=Math.max(...all)*1.05, Y=n=>H-B-n/ymax*(H-B-T);
  const band=(c,col)=>`<path d="M${c.t.map((t,i)=>`${X(t).toFixed(1)} ${Y(c.hi[i]).toFixed(1)}`).join('L')}L${[...c.t].reverse().map((t,i)=>`${X(t).toFixed(1)} ${Y([...c.lo].reverse()[i]).toFixed(1)}`).join('L')}Z" fill="${col}" opacity=".18"/>`;
  const line=(c,col,w)=>`<path d="M${c.t.map((t,i)=>`${X(t).toFixed(1)} ${Y(c.mean[i]).toFixed(1)}`).join('L')}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
  let s=`<path d="M${L} ${Y(0)}H${W-R}" stroke="currentColor" opacity=".25"/>`;
  const step=(m=>{const e=Math.pow(10,Math.floor(Math.log10(m)));return [1,2,5,10].map(k=>k*e).find(v=>m/v<=4)||e})(ymax);
  for(let n=0;n<=ymax;n+=step)s+=`<path d="M${L} ${Y(n)}H${W-R}" stroke="currentColor" opacity=".08"/><text x="${L-8}" y="${Y(n)+4}" text-anchor="end">${n>=1000?(n/1000)+'k':n}</text>`;
  for(const t of [0,24,48,72,96])s+=`<text x="${X(t)}" y="${H-8}" text-anchor="${t===96?'end':'middle'}">${t===96?'96 h':t}</text>`;
  s+=`<text x="${L-8}" y="10" text-anchor="end">cells</text>`;
  if(ctl)s+=band(ctl,'#8aa6ac')+line(ctl,'#8aa6ac',1.6);
  s+=band(cur,'#ff9f94')+line(cur,'#0c5964',2.4);
  ax(sv,W,H); sv.innerHTML=s+`<text x="${X(96)}" y="${Y(ctl?ctl.mean.at(-1):0)-6}" text-anchor="end" opacity=".8">unirradiated</text>`;
}
function spread(){
  const sv=$('spread'), W=sv.clientWidth, H=170; if(!W)return;
  const h=D.doseHist[key(...ctrl())]; const [b,d]=ctrl();
  if(!h||!D.doses[d]){sv.innerHTML='';$('spreadHint').textContent=D.doses[d]?'':'No dose delivered.';return}
  const L=40,R=10,T=12,B=26, n=h.h.length, mx=Math.max(...h.h);
  const X=i=>L+i/n*(W-L-R), Y=v=>H-B-v/mx*(H-B-T), bw=(W-L-R)/n-1.5;
  let s='';
  for(let i=0;i<n;i++)s+=`<rect x="${X(i).toFixed(1)}" y="${Y(h.h[i]).toFixed(1)}" width="${bw.toFixed(1)}" height="${(H-B-Y(h.h[i])).toFixed(1)}" fill="#0c5964" opacity=".85"/>`;
  s+=`<path d="M${L} ${H-B}H${W-R}" stroke="currentColor" opacity=".25"/>`;
  for(const i of [0,n/2,n])s+=`<text x="${X(i)}" y="${H-8}" text-anchor="${i===0?'start':i===n?'end':'middle'}">${(h.lo+h.w*i).toFixed(1)}${i===n?' Gy':''}</text>`;
  s+=`<text x="${L-6}" y="12" text-anchor="end">cells</text>`;
  ax(sv,W,H); sv.innerHTML=s;
  const sv2=D.survival[key(...ctrl())];
  $('spreadHint').textContent=sv2?`Prescribed ${D.doses[ctrl()[1]]} Gy; individual cells got ${(sv2.dose[0]-2*sv2.dose[1]).toFixed(2)} to ${(sv2.dose[0]+2*sv2.dose[1]).toFixed(2)} Gy (mean ± 2 SD).`:'';
}
function lq(){
  const sv=$('lq'), W=sv.clientWidth, H=sv.clientHeight||360; if(!W)return;
  const r=state.rad, L=62,R=140,T=30,B=40, dmax=Math.max(...D.doses);
  const pts=b=>D.doses.map(d=>[d,D.survival[`${D.radii[r]}|${b}|${d}`]]).filter(x=>x[1]);
  let lo=1; for(const b of D.beamIds)for(const [,s] of pts(b))lo=Math.min(lo,s.sf[0]||1);
  const decades=Math.max(1,Math.ceil(-Math.log10(Math.max(lo,1e-4))));
  const X=d=>L+d/dmax*(W-L-R), Y=s=>T+(-Math.log10(Math.max(s,Math.pow(10,-decades)))/decades)*(H-T-B);
  let s=`<path d="M${L} ${T}V${H-B}H${W-R}" stroke="currentColor" opacity=".3" fill="none"/>`;
  for(let k=0;k<=decades;k++){const v=Math.pow(10,-k);
    s+=`<path d="M${L} ${Y(v)}H${W-R}" stroke="currentColor" opacity=".1"/><text x="${L-8}" y="${Y(v)+4}" text-anchor="end">${k===0?'1':'10⁻'+k}</text>`}
  for(const d of D.doses)s+=`<text x="${X(d)}" y="${H-B+20}" text-anchor="middle">${d}</text>`;
  s+=`<text x="${(L+W-R)/2}" y="${H-6}" text-anchor="middle">dose (Gy)</text>`;
  s+=`<text x="${L}" y="${T-8}" text-anchor="start">surviving fraction</text>`;
  D.beamIds.forEach((b,i)=>{
    const P=pts(b), col=['#8aa6ac','#2f8f9b','#0c5964','#ffb300','#ff9f94'][i%5], on=b===state.beam;
    const d=P.map(([x,v],j)=>`${j?'L':'M'}${X(x).toFixed(1)} ${Y(v.sf[0]).toFixed(1)}`).join('');
    s+=`<path d="${d}" fill="none" stroke="${col}" stroke-width="${on?3:1.6}" opacity="${on?1:.55}"/>`;
    P.forEach(([x,v])=>{s+=`<circle cx="${X(x).toFixed(1)}" cy="${Y(v.sf[0]).toFixed(1)}" r="${on?4.5:3}" fill="${col}" opacity="${on?1:.55}"/>`});
    const last=P.at(-1), bm=D.beams[b];
    s+=`<text x="${X(last[0])+10}" y="${Y(last[1].sf[0])+4}" text-anchor="start" fill="${col}" opacity="${on?1:.7}" font-weight="${on?600:400}">${bm.particle.replace(/^(\d+)/,'$1-')} · ${bm.let} keV/µm</text>`;
  });
  ax(sv,W,H); sv.innerHTML=s;
}
function stats(){
  const s=D.survival[key(...ctrl())], c=D.curves[key(...ctrl())], ctl=D.curves[`${D.radii[state.rad]}|0|0`];
  if(!s)return;
  const cell=(v,l,hi)=>`<div class="stat${hi?' hi':''}"><b>${v}</b><span>${l}</span></div>`;
  const pct=x=>x<0.01?(100*x).toFixed(2)+'%':(100*x).toFixed(1)+'%';
  const end=c?c.mean.at(-1):0, e0=ctl?ctl.mean.at(-1):0;
  $('stats').innerHTML=
    cell(pct(s.sf[0]),'clonogenic survival',1)+
    cell(pct(s.sp[0]),'GSM² mean survival probability')+
    cell(fmt(s.x[0],1),'sublethal lesions per cell')+
    cell(e0?fmt(end/e0*100,0)+'%':'—','cells at 96 h, relative to unirradiated');
}
}
