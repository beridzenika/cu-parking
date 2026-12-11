/* AI 3 · UNCERTAINTY — Bayesian network for late arrival and no-show, exact inference by enumeration. */
/* ===== 3. UNCERTAINTY: Bayesian network, inference by enumeration ===== */
const SLOTS=['morning','midday','evening'];
const BN={order:['W','S','E','R','T','A'],vars:{
 W:{dom:['sunny','rain','snow'],par:[],cpt:()=>[.6,.3,.1]},
 S:{dom:SLOTS,par:[],cpt:()=>[.4,.35,.25]},
 E:{dom:['yes','no'],par:[],cpt:()=>[.2,.8]},
 R:{dom:['good','poor'],par:[],cpt:()=>[.75,.25]},
 T:{dom:['light','heavy'],par:['W','S'],cpt:(w,s)=>{const h={sunny:[.5,.3,.55],rain:[.75,.55,.8],snow:[.9,.75,.9]}[w][SLOTS.indexOf(s)];return[1-h,h]}},
 A:{dom:['ontime','late','noshow'],par:['T','R','E'],cpt:(tr,r,e)=>{const p={'light|good':[.85,.12,.03],'heavy|good':[.6,.35,.05],'light|poor':[.6,.22,.18],'heavy|poor':[.35,.4,.25]}[tr+'|'+r].slice();
  if(e==='yes'){p[1]*=.8;p[2]*=.4;p[0]=1-p[1]-p[2]}return p}}}};
function bnQuery(q,ev){const out=Object.fromEntries(BN.vars[q].dom.map(d=>[d,0]));
 const rec=(i,asg,p)=>{if(i===BN.order.length){out[asg[q]]+=p;return}const v=BN.order[i],V=BN.vars[v],pr=V.cpt(...V.par.map(x=>asg[x]));
  V.dom.forEach((d,j)=>{if(ev[v]!=null&&ev[v]!==d)return;rec(i+1,{...asg,[v]:d},p*pr[j])})};
 rec(0,{},1);const z=Object.values(out).reduce((a,b)=>a+b,0);for(const k in out)out[k]/=z;return out}
const slotOf=ms=>{const h=new Date(ms).getHours();return h<11?'morning':h<15?'midday':'evening'};
function reliability(plate){const past=S.res.filter(r=>r.plate===plate&&(r.status==='noshow'||r.status==='completed'||r.status==='arrived'));
 if(past.some(r=>r.status==='noshow'||(r.arr??0)>15))return'poor';if(past.filter(r=>Math.abs(r.arr??99)<=5).length>=2)return'good';return null}
function arrivalP(r){return bnQuery('A',{W:S.weather,S:slotOf(r.start),E:S.exam?'yes':'no',R:reliability(r.plate)})}
const holdMin=r=>10+Math.round(20*arrivalP(r).late);
