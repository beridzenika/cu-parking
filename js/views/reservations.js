/* View: reservations and the optimizer panel. */
RV.reservations=()=>{fillSel('#rfRole',ROLES,roleLab);fillSel('#rfNeeds',NEEDS,needLab);
 const d0=dayStart(now()),days=[0,1,2,3,4,5,6];fillSel('#rfDay',days,i=>{const d=new Date(d0+i*DAY+12*HOUR);return i<2?dlabel(d.getTime()):t('dow_'+d.getDay())+' '+pad(d.getDate())+'.'+pad(d.getMonth()+1)});
 if(!$('#rfTime').value){const n=new Date(now()+HOUR);$('#rfTime').value=pad(n.getHours())+':00'}
 $('#plates').innerHTML=Object.keys(S.veh).map(p=>`<option value="${p}">${esc(S.veh[p].name)}</option>`).join('');
 resPreview();renderOpt();
 $$('#resFilter button').forEach(b=>b.classList.toggle('on',b.dataset.rf===RF));
 const tm=now();let list=S.res.slice().sort((a,b)=>a.start-b.start);if(RF==='up')list=list.filter(r=>(r.status==='booked'||r.status==='arrived')&&r.end>tm-HOUR);
 $('#resTbl').innerHTML=`<thead><tr><th>${t('plate')}</th><th>${t('role')}</th><th>${t('time')}</th><th>${t('spot')}</th><th>${t('status')}</th><th>${t('prediction')}</th><th>${t('arrival')}</th><th></th></tr></thead><tbody>${list.map(r=>{const p=r.status==='booked'?arrivalP(r):null;
  return`<tr><td><span class="plate">${esc(r.plate)}</span><br><small class="note">${esc(r.name||'')}</small></td><td>${roleLab(r.role)}${r.needs!=='none'?' · '+needLab(r.needs):''}</td><td class="nw">${when(r.start)}–${hm(r.end)}</td><td><b>${r.spot}</b> <small class="note">${typeLab(SP[r.spot].type)}</small></td><td><span class="st ${r.status}">${t('rs_'+r.status)}</span></td>
  <td>${p?`<small>${t('p_late')} ${pct(p.late)} · ${t('p_noshow')} ${pct(p.noshow)}</small>${pBar(p)}`:''}</td><td>${r.arr!=null?`<span class="st ${r.arr>5?'late':r.arr<-5?'early':'ontime'}">${t(r.arr>5?'arr_late':r.arr<-5?'arr_early':'arr_ontime',{m:Math.abs(r.arr)})}</span>`:''}</td>
  <td>${r.status==='booked'?`<div class="acts"><button class="btn sm" type="button" data-checkin="${r.plate}">${t('to_gate')}</button><button class="btn sm warn" type="button" data-cancel="${r.id}">${t('cancel')}</button></div>`:''}</td></tr>`}).join('')}</tbody>`;
 if(!list.length)$('#resTbl').innerHTML=`<tbody><tr><td class="note">${t('none')}</td></tr></tbody>`};
function resDraft(){const day=+$('#rfDay').value||0,[h,m]=($('#rfTime').value||'09:00').split(':').map(Number),dur=clamp(parseFloat($('#rfDur').value)||2,.5,12);
 const start=dayStart(now())+day*DAY+h*HOUR+m*MIN;return{plate:normPlate($('#rfPlate').value),name:S.veh[normPlate($('#rfPlate').value)]?.name||'',role:$('#rfRole').value,needs:$('#rfNeeds').value,start,end:start+dur*HOUR}}
function resPreview(){const d=resDraft(),f=resFacts(d),p=arrivalP(d),sp=bestSpotFor(d),rel=d.plate?reliability(d.plate):null;
 $('#rfPred').innerHTML=`<div>${t('kb_allowed')}: <b>${[...f.allowed].map(typeLab).join(', ')}</b>${f.prefer?' · '+t('kb_prefer')+': <b>'+typeLab(f.prefer)+'</b>':''}</div>
 <div>${sp?t('suggest_spot',{s:sp,m:metres(sp)}):`<span class="warn">${t('no_spot')}</span>`}</div>
 <div class="pl"><span>${t('p_on')} ${pct(p.ontime)} · ${t('p_late')} ${pct(p.late)} · ${t('p_noshow')} ${pct(p.noshow)}</span></div>${pBar(p)}
 <div class="note" style="margin:0">${t('rel_'+(rel||'none'))} · ${t('hold_v',{m:10+Math.round(20*p.late)})}</div>`}
function renderOpt(){const o=S.opt,n=S.res.filter(r=>r.status==='booked'&&r.start>now()-30*MIN).length;
 $('#optOut').innerHTML=o?`<div class="optnums"><div><span>${t('opt_cost')}</span><b>${Math.round(o.start)} → ${Math.round(o.best)}</b></div><div><span>${t('opt_moved')}</span><b>${o.moved} / ${o.n}</b></div><div><span>${t('opt_conf')}</span><b>${o.startConf} → ${o.endConf}</b></div></div>`:`<p class="note">${t('opt_none',{n})}</p>`;
 $('#optFig').style.display=o?'':'none';const tr=o?o.trace:[];chart($('#ch-opt'),{x:[0,Math.max(1,tr.length-1)],y:[0,Math.max(10,...tr)*1.05],series:[{pts:tr.map((v,i)=>[i,v]),c:'var(--blue)',area:1}],xt:[],xf:x=>x,yt:o?[0,Math.round(Math.max(...tr)/2),Math.round(Math.max(...tr))]:[0],yf:y=>Math.round(y),legend:[[t('opt_curve'),'var(--blue)']]});
 $$('[data-opt-out]').forEach(e=>e.innerHTML=$('#optOut').innerHTML)}
