/* View: dashboard. */
RV.dashboard=()=>{const tm=now(),c={f:0,o:0,r:0};for(const sp of SPOTS)c[spotStatus(sp.id,tm).st]++;
 const d0=dayStart(tm),done=S.ses.filter(s=>s.exit&&s.exit>=d0&&s.exit<=tm),rev=done.reduce((a,s)=>a+(s.fee||0),0),ent=S.ses.filter(s=>s.entry>=d0&&s.entry<=tm).length;
 $('#dashH').textContent=t('dash_h',{n:c.f});$('#dashSub').textContent=t('dash_sub',{o:pct(c.o/SPOTS.length),r:c.r,rate:gel(rateAt(tm))});
 $('#kpis').innerHTML=[['f',t('st_f'),c.f,t('of_n',{n:SPOTS.length})],['o',t('st_o'),c.o,pct(c.o/SPOTS.length)+' '+t('occ_l')],['r',t('st_r'),c.r,t('held')],['',t('rev_today'),gel(rev),t('n_paid',{n:done.length})],['p',t('entries_today'),ent,t('since_mid')]].map(([k,a,b,s])=>`<div class="kpi ${k}"><span>${a}</span><b>${b}</b><small>${s}</small></div>`).join('');
 $('#map-dash').innerHTML=lotHTML({route:ROUTE});$$('.lg').forEach(e=>e.innerHTML=legendHTML());
 fillSel('#wSel',['sunny','rain','snow'],w=>t('w_'+w));$('#wSel').value=S.weather;$('#examChk').checked=S.exam;
 const fc=forecastDay(tm),act=actualToday();
 chart($('#ch-dash'),{x:[7,22],y:[0,1],series:[{pts:fc,c:'var(--blue)',area:1},{pts:act,c:'var(--occ)',w:2.5,dots:1}],xt:[8,10,12,14,16,18,20,22],xf:h=>pad(h)+':00',yt:[0,.5,1],yf:pct,now:hourNow(),legend:[[t('fc_pred'),'var(--blue)'],[t('fc_act'),'var(--occ)']]});
 const hn=hourNow(),rest=fc.filter(p=>p[0]>=Math.floor(hn)&&p[0]<=20),pk=fc.reduce((a,b)=>b[1]>a[1]?b:a),qu=(rest.length?rest:fc).reduce((a,b)=>b[1]<a[1]?b:a);
 $('#fcNote').innerHTML=t('fc_note',{peak:pad(pk[0])+':00',p:pct(pk[1]),quiet:pad(qu[0])+':00',q:pct(qu[1])});
 const up=S.res.filter(r=>r.status==='booked').sort((a,b)=>a.start-b.start).slice(0,6);
 $('#upc').innerHTML=up.length?up.map(r=>{const p=arrivalP(r),dl=Math.round((tm-r.start)/MIN);return`<div><div class="dbadge"><b>${hm(r.start)}</b><small>${dlabel(r.start)}</small></div><div class="ub"><div class="ut"><span class="plate">${esc(r.plate)}</span><b>${t('spot')} ${r.spot}</b>${dl>0?`<span class="st late">+${dl}′</span>`:-dl<=90?`<span class="st booked">${t('in_min',{m:-dl})}</span>`:''}</div><small>${t('p_late')} ${pct(p.late)} · ${t('p_noshow')} ${pct(p.noshow)} · ${t('hold_until',{t:hm(r.start+holdMin(r)*MIN)})}</small>${pBar(p)}</div></div>`}).join(''):`<p class="note">${t('no_upc')}</p>`;
 $('#evs').innerHTML=S.ev.filter(e=>e.t<=tm).slice(0,14).map(e=>`<li><time>${hm(e.t)}</time><span>${t('ev_'+e.k,e.p)}</span></li>`).join('')};
