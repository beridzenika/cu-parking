/* View: chat assistant and the NLP debug panel. */
RV.assistant=()=>{if(!S.chat.length)S.chat.push({w:'b',h:t('bot_hello')});
 $('#msgs').innerHTML=S.chat.map(m=>`<div class="msg ${m.w}">${m.w==='u'?esc(m.x):m.h}</div>`).join('');$('#msgs').scrollTop=1e9;
 $('#chips').innerHTML=(L[S.lang].chips||L.en.chips).map(c=>`<button type="button" data-chip="${esc(c)}">${esc(c)}</button>`).join('');
 $('#nlpDbg').innerHTML=nlpDbgHTML(LASTNLP)};
function nlpDbgHTML(n){if(!n)return`<p class="note">${t('nlp_empty')}</p>`;const e=n.e;
 const ents=[e.plate&&[t('plate'),`<span class="plate">${esc(e.plate)}</span>`],e.day!=null&&[t('date'),e.day?t('tomorrow'):t('today')],e.time&&[t('time'),pad(e.time.h)+':'+pad(e.time.m)],e.dur&&[t('hours'),e.dur],e.type&&[t('type'),typeLab(e.type)],[t('lang'),e.lang==='ka'?'ქართული':'English']].filter(Boolean);
 return`<div><h3>1 · ${t('nlp_tokens')}</h3><div class="toks">${n.cl.toks.map(x=>`<span>${esc(x)}</span>`).join('')||'—'}</div></div>
 <div><h3>2 · ${t('nlp_stems')}</h3><div class="toks">${n.cl.stems.map(x=>`<span>${esc(x)}</span>`).join('')||'—'}</div><p class="note">${t('nlp_feats',{n:n.cl.nf,k:n.cl.known})}</p></div>
 <div><h3>3 · ${t('nlp_intent')}</h3><div class="bars">${n.cl.ranked.slice(0,4).map(([c,p])=>`<div><span>${t('in_'+c)}</span><div class="pbar"><i style="width:${p*100}%;background:var(--blue)"></i></div><b class="num">${pct(p)}</b></div>`).join('')}</div></div>
 <div><h3>4 · ${t('nlp_ents')}</h3><dl class="kv" style="margin:0">${ents.map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl></div>
 <div><h3>5 · ${t('nlp_action')}</h3><p style="margin:0"><b>${t('in_'+n.intent)}</b>${S.pend?' · '+t('nlp_wait'):''}</p></div>`}
const ACT={
 avail(e,l){const tm=now(),fr=SPOTS.filter(s=>spotStatus(s.id,tm).st==='f'),by=ty=>fr.filter(s=>s.type===ty).length;
  const ty=e.type||'reg',best=fr.filter(s=>s.type===ty).sort((a,b)=>WALK[a.id]-WALK[b.id])[0];
  let h=tl(l,'bot_avail',{n:fr.length,t:SPOTS.length,reg:by('reg'),vip:by('vip'),ev:by('ev'),dis:by('dis')});
  if(best){ROUTE=routeTo(best.id);h+=' '+tl(l,'bot_nearest',{s:best.id,ty:tl(l,'ty_'+ty),n:ROUTE.len-1})}else h+=' '+tl(l,'bot_none_type',{ty:tl(l,'ty_'+ty)});return h},
 reserve(e,l){if(!e.plate){S.pend={intent:'reserve',e,lang:l};return tl(l,'bot_ask_plate')}
  const v=S.veh[e.plate],tm=now(),hh=e.time?e.time.h:new Date(tm+HOUR).getHours(),mm=e.time?e.time.m:0;let day=e.day;
  if(day==null)day=(hh*60+mm<new Date(tm).getHours()*60+new Date(tm).getMinutes())?1:0;
  const start=dayStart(tm)+day*DAY+hh*HOUR+mm*MIN;if(start<tm-10*MIN)return tl(l,'bot_past');
  const role=v?.role||'guest',needs=e.type==='ev'?'ev':e.type==='dis'?'dis':v?.permit?'dis':v?.ev?'ev':'none';
  const r=makeRes({plate:e.plate,name:v?.name||'',role,needs,start,end:start+(e.dur||2)*HOUR});S.pend=null;if(!r)return tl(l,'bot_nospot');
  const p=arrivalP(r);let h=tl(l,'bot_reserved',{s:r.spot,p:r.plate,w:when(r.start,l),e:hm(r.end),ty:tl(l,'ty_'+SP[r.spot].type),pl:pct(p.late)});
  if(e.type==='vip'&&role!=='vip')h+=' '+tl(l,'bot_vip_no');return h},
 tariff(e,l){const tm=now(),role=e.plate?roleOf(e.plate):'guest';if(e.dur){const f=calcFee(tm,tm+e.dur*HOUR,role);return tl(l,'bot_tariff_calc',{d:e.dur,r:tl(l,'role_'+role),f:gel(f.total)})}
  return tl(l,'bot_tariff',{r:gel(rateAt(tm)),b:S.tariff.bands.map(b=>`${pad(b.f)}–${pad(b.t)}: ${b.r} ₾`).join(' · '),m:S.tariff.free})},
 forecast(e,l){const tm=now();if(e.time){let day=e.day??(e.time.h<new Date(tm).getHours()?1:0);const ms=dayStart(tm)+day*DAY+e.time.h*HOUR,v=knn({dow:new Date(ms).getDay(),h:e.time.h,rain:S.weather!=='sunny'});
   return tl(l,'bot_fc_at',{w:when(ms,l),p:pct(v),f:Math.round((1-v)*SPOTS.length)})}
  const ms=e.day?tm+DAY:tm,fc=forecastDay(ms),pk=fc.reduce((a,b)=>b[1]>a[1]?b:a),hn=e.day?7:hourNow(),rest=fc.filter(p=>p[0]>=hn&&p[0]<=20),qu=(rest.length?rest:fc).reduce((a,b)=>b[1]<a[1]?b:a);
  return tl(l,'bot_fc_day',{d:dlabel(ms,l),pk:pad(pk[0])+':00',pp:pct(pk[1]),q:pad(qu[0])+':00',qp:pct(qu[1])})},
 findcar(e,l){if(!e.plate){S.pend={intent:'findcar',e,lang:l};return tl(l,'bot_ask_plate')}S.pend=null;const s=activeSes(e.plate);if(!s)return tl(l,'bot_car_none',{p:e.plate});
  ROUTE=routeTo(s.spot,DOOR);return tl(l,'bot_car',{p:e.plate,s:s.spot,n:ROUTE.len-1,m:metres(s.spot),t:hm(s.entry)})+` <button class="btn sm" type="button" data-showroute="${s.spot}">${tl(l,'show_route')}</button>`},
 cancel(e,l){if(!e.plate){S.pend={intent:'cancel',e,lang:l};return tl(l,'bot_ask_plate')}S.pend=null;const r=S.res.filter(x=>x.plate===e.plate&&x.status==='booked').sort((a,b)=>a.start-b.start)[0];
  if(!r)return tl(l,'bot_cancel_none',{p:e.plate});r.status='cancelled';logEv('cancel',{plate:r.plate,spot:r.spot});return tl(l,'bot_cancel',{p:r.plate,w:when(r.start,l),s:r.spot})},
 help(e,l){return tl(l,'bot_help')}};
function chatHandle(text){const e=entities(text),cl=nbClassify(text);let intent=cl.ranked[0][0];const conf=cl.ranked[0][1];
 const plateOnly=e.plate&&text.replace(/[A-Za-z]{2}[-\s]?\d{3}[-\s]?[A-Za-z]{2}/,'').replace(/[^\p{L}]/gu,'').length<4;
 if(!KA.test(text)&&!/[a-z]{3,}/i.test(text.replace(/[A-Za-z]{2}[-\s]?\d{3}[-\s]?[A-Za-z]{2}/,'')))e.lang=S.pend?.lang||S.lang;
 if(S.pend&&e.plate&&(plateOnly||conf<.6)){intent=S.pend.intent;for(const k in S.pend.e)if(e[k]==null&&k!=='lang')e[k]=S.pend.e[k];e.lang=S.pend.lang}
 else if(!cl.known||conf<.35)intent='unknown';
 if(S.pend&&intent!==S.pend.intent)S.pend=null;
 const reply=ACT[intent]?ACT[intent](e,e.lang):tl(e.lang,'bot_unknown');LASTNLP={text,cl,e,intent};return reply}
