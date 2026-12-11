/* View: parking spots. */
RV.lot=()=>{fillSel('#fType',['all',...TYPES],x=>x==='all'?t('all'):typeLab(x));fillSel('#fSt',['all','f','o','r'],x=>x==='all'?t('all'):t('st_'+x));
 const ft=$('#fType').value,fs=$('#fSt').value;
 $('#map-lot').innerHTML=lotHTML({route:ROUTE&&ROUTE.spot===SEL?ROUTE:null,sel:SEL,filter:(sp,st)=>(ft==='all'||sp.type===ft)&&(fs==='all'||st===fs)});$$('.lg').forEach(e=>e.innerHTML=legendHTML());
 $('#spotInfo').innerHTML=spotInfoHTML(SEL);
 $('#typeStats').innerHTML=TYPES.map(ty=>{const all=SPOTS.filter(s=>s.type===ty),fr=all.filter(s=>spotStatus(s.id).st==='f').length;return`<div><span>${typeLab(ty)}</span><div class="pbar"><i style="width:${fr/all.length*100}%;background:var(--free)"></i></div><b class="num">${fr} / ${all.length}</b></div>`}).join('')};
function spotInfoHTML(id){if(!id)return`<h2>${t('spot_none_h')}</h2><p class="note">${t('spot_none')}</p>`;
 const sp=SP[id],st=spotStatus(id),ses=st.st==='o'?st.s:null,tm=now(),up=S.res.filter(r=>r.spot===id&&r.status==='booked'&&r.end>tm).sort((a,b)=>a.start-b.start);
 return`<div class="ch"><h2>${t('spot')} ${id}</h2><span class="st ${st.st}">${t('st_'+st.st)}</span></div><dl class="kv"><dt>${t('type')}</dt><dd>${typeLab(sp.type)}</dd><dt>${t('walk')}</dt><dd>${t('walk_v',{m:metres(id)})}</dd>
 ${ses?`<dt>${t('car')}</dt><dd><span class="plate">${esc(ses.plate)}</span></dd><dt>${t('since')}</dt><dd>${hm(ses.entry)} · ${durTxt(tm-ses.entry)}</dd><dt>${t('fee_so_far')}</dt><dd>${gel(calcFee(ses.entry,tm,ses.role||roleOf(ses.plate)).total)}</dd>`:''}
 <dt>${t('bookings')}</dt><dd>${up.length?up.map(r=>`<span class="plate">${esc(r.plate)}</span> ${when(r.start)}–${hm(r.end)}`).join('<br>'):t('none')}</dd></dl><div class="acts"><button class="btn" type="button" data-route="${id}">${t('show_route')}</button></div>${ROUTE&&ROUTE.spot===id?`<p class="note">${t('route_note',{n:ROUTE.len-1,e:ROUTE.explored})}</p>`:''}`}
