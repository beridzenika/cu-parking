/* AI 4 · OPTIMIZATION — booking-to-bay allocation with simulated annealing. */
/* ===== 4. OPTIMIZATION: domains from the KB + simulated annealing ===== */
function optimize(){const tm=now();
 const R0=S.res.filter(r=>r.status==='booked'&&r.start>tm-30*MIN);
 const dom=R0.map(r=>{const f=resFacts(r);return SPOTS.filter(sp=>f.allowed.has(sp.type)&&!(r.start<tm+2*HOUR&&S.ses.some(s=>s.spot===sp.id&&!s.exit))&&!S.res.some(o=>o.status==='arrived'&&o.spot===sp.id&&overlap(o,r))).map(sp=>sp.id)});
 const R=R0.filter((r,i)=>dom[i].length),D=dom.filter(d=>d.length);if(R.length<2)return null;
 const pref=R.map(r=>resFacts(r).prefer),wt=R.map(r=>(r.role==='vip'||r.needs==='dis')?2:1);
 const conflicts=a=>{let n=0;for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++)if(a[i]===a[j]&&overlap(R[i],R[j]))n++;return n};
 const cost=a=>{let c=0;for(let i=0;i<a.length;i++)c+=typeCost(SP[a[i]],pref[i],wt[i]);return c+conflicts(a)*100};
 let cur=R.map((r,i)=>D[i].includes(r.spot)?r.spot:D[i][0]),cc=cost(cur);const start=cc,startConf=conflicts(cur);let best=cur.slice(),bc=cc;const trace=[cc];let T=30;const rng=Math.random;
 for(let it=0;it<6000;it++){const n=cur.slice(),i=rng()*R.length|0;
  if(rng()<.5){const j=rng()*R.length|0;if(D[i].includes(n[j])&&D[j].includes(n[i]))[n[i],n[j]]=[n[j],n[i]]}else n[i]=D[i][rng()*D[i].length|0];
  const nc=cost(n);if(nc<=cc||rng()<Math.exp((cc-nc)/T)){cur=n;cc=nc}if(cc<bc){bc=cc;best=cur.slice()}T*=.9988;if(it%60===0)trace.push(cc)}
 trace.push(bc);let moved=0;R.forEach((r,i)=>{if(r.spot!==best[i]){r.spot=best[i];moved++}});
 S.opt={start,best:bc,trace,moved,n:R.length,startConf,endConf:conflicts(best),at:tm};logEv('opt',{n:R.length,moved,from:Math.round(start),to:Math.round(bc)});return S.opt}
