/* App entry point: event wiring and start-up. Loaded last. */
/* ================= EVENTS ================= */
function bind(){
 window.addEventListener('hashchange',go);
 document.addEventListener('click',ev=>{const b=ev.target.closest('button,[data-spot]');if(!b)return;const d=b.dataset;
  if(d.clock){S.offset+=(+d.clock)*MIN;render();toast(t('clock_moved',{t:hm(now())}))}
  else if(d.lang){S.lang=d.lang;applyI18n();render()}
  else if(b.id==='themeBtn'){S.theme=effTheme()==='dark'?'light':'dark';document.documentElement.dataset.theme=S.theme;render();RO.disconnect();for(const s of CHS.keys())RO.observe(s)}
  else if(b.id==='resetBtn')modal(`<h2>${t('reset_q')}</h2><p class="note" style="margin:0">${t('reset_p')}</p><div class="acts"><button class="btn pri" type="button" data-doreset>${t('reset')}</button><button class="btn" type="button" data-close>${t('cancel_btn')}</button></div>`);
  else if(d.doreset!=null){seed(S);ROUTE=null;SEL=null;LASTGATE=null;LASTOCR=null;LASTNLP=null;closeModal();applyI18n();render();toast(t('reset_done'))}
  else if(d.close!=null)closeModal();
  else if(b.id==='simBtn'){const before=S.ev.length;simulate();render();toast(t('sim_done',{t:hm(now())}))}
  else if(d.spot){SEL=d.spot;if(VIEW!=='lot'){location.hash='lot'}else render()}
  else if(d.route){ROUTE=routeTo(d.route);render()}
  else if(d.showroute){ROUTE=routeTo(d.showroute,DOOR);location.hash='lot';SEL=d.showroute}
  else if(d.cancel){const r=S.res.find(x=>x.id===+d.cancel);if(r){r.status='cancelled';logEv('cancel',{plate:r.plate,spot:r.spot});render();toast(t('cancelled'))}}
  else if(d.checkin){$('#gPlate').value=d.checkin;location.hash='gate'}
  else if(d.rf){RF=d.rf;render()}
  else if(b.id==='optBtn'||d.runopt!=null){const o=optimize();render();toast(o?t('opt_done',{a:Math.round(o.start),b:Math.round(o.best),m:o.moved}):t('opt_few'))}
  else if(b.id==='genPlate'){const p=$('#genFor').value||randPlate(Math.random),im=makePlateImage(p);CAM.src=im.c;CAM.rect=im.rect;camDraw();$('#ocrOut').innerHTML='';LASTOCR=null;toast(t('gen_done'))}
  else if(b.id==='readBtn'){if(!CAM.src){toast(t('cam_need'));return}if(!NN.ready){toast(t('nn_wait'));return}const r=CAM.rect||{x:0,y:0,w:CAM.src.width,h:CAM.src.height};
   const o=readPlate(CAM.src,r);LASTOCR=o;renderOCR(o);if(o.chars.length){$('#gPlate').value=o.plate;$('#gPlate').dataset.conf=o.conf}}
  else if(b.id==='inBtn'){const p=$('#gPlate').value,c=$('#gPlate').dataset.conf;const o=doEntry(p,c!=null&&c!==''?+c:null);LASTGATE=()=>gateEntryHTML(o);if(o.f&&o.f.decision==='admit')toast(t('admitted',{p:o.plate,s:o.spot}));render()}
  else if(d.confirm){const o=doEntry(d.confirm,1,true);LASTGATE=()=>gateEntryHTML(o);render()}
  else if(b.id==='outBtn'){const q=exitQuote($('#gPlate').value);if(!q.err)ROUTE=null;LASTGATE=()=>gateExitHTML(q);render()}
  else if(d.pay){const q=exitQuote(d.pay);if(q.err)return;modal(`<span class="tag sim" style="justify-self:start">${t('simulated')}</span><h2>${t('pay_h')}</h2><p style="margin:0"><span class="plate">${esc(q.plate)}</span> · <b style="font-size:24px">${gel(q.fee.total)}</b></p>
   <div class="seg" id="payM"><button type="button" class="on" data-m="card">${t('pm_card')}</button><button type="button" data-m="cash">${t('pm_cash')}</button><button type="button" data-m="acct">${t('pm_acct')}</button></div><p class="note" style="margin:0">${t('pay_note')}</p>
   <div class="acts"><button class="btn pri" type="button" data-dopay="${q.plate}">${t('pay_confirm')}</button><button class="btn" type="button" data-close>${t('cancel_btn')}</button></div>`)}
  else if(d.m){$$('#payM button').forEach(x=>x.classList.toggle('on',x===b))}
  else if(d.dopay){const q=exitQuote(d.dopay);if(!q.err){const m=$('#payM .on')?.dataset.m||'card';doExit(q,m);LASTGATE=()=>`<div class="decision"><p><span class="plate">${esc(q.plate)}</span> <span class="st completed">${t('paid_out')}</span></p><p>${t('receipt',{f:gel(q.s.fee),m:t('pm_'+m),t:hm(q.s.exit)})}</p></div>`}closeModal();render();toast(t('paid_out'))}
  else if(d.chip){sendChat(d.chip)}
  else if(b.id==='addBand'){S.tariff.bands.push({f:0,t:1,r:1});$('#bandTbl').innerHTML='';render()}
  else if(d.delband){S.tariff.bands.splice(+d.delband,1);$('#bandTbl').innerHTML='';render()}
  else if(d.nntest!=null)aiNnTest();
  else if(d.nntrain!=null)nnTrain(()=>{aiNn();nnStatus()});
 });
 $('#modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal();const g=e.target.closest&&e.target.closest('g[data-spot]');if(g&&(e.key==='Enter'||e.key===' ')){e.preventDefault();g.dispatchEvent(new MouseEvent('click',{bubbles:true}))}});
 $('#wSel').addEventListener('change',e=>{S.weather=e.target.value;render()});$('#examChk').addEventListener('change',e=>{S.exam=e.target.checked;render()});
 $('#fType').addEventListener('change',render);$('#fSt').addEventListener('change',render);
 $('#resForm').addEventListener('input',e=>{if(e.target.id==='rfPlate'){const v=S.veh[normPlate(e.target.value)];if(v){$('#rfRole').value=v.role;$('#rfNeeds').value=v.permit?'dis':v.ev?'ev':'none'}}resPreview()});
 $('#resForm').addEventListener('change',resPreview);
 $('#resForm').addEventListener('submit',e=>{e.preventDefault();const d=resDraft();if(!d.plate){toast(t('err_bad_plate'));return}if(d.start<now()-10*MIN){toast(t('bot_past'));return}
  const r=makeRes(d);if(!r){toast(t('no_spot'));return}render();toast(t('booked_ok',{s:r.spot,p:r.plate}))});
 $('#gPlate').addEventListener('input',e=>{e.target.dataset.conf=''});
 $('#upl').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;const im=new Image();im.onload=()=>{const k=Math.min(1,1400/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);CAM.src=c;CAM.rect={x:0,y:0,w:c.width,h:c.height};camDraw();URL.revokeObjectURL(im.src);toast(t('crop_hint'))};im.onerror=()=>toast(t('img_bad'));im.src=URL.createObjectURL(f);e.target.value=''});
 const cam=$('#cam');
 cam.addEventListener('pointerdown',e=>{if(!CAM.src)return;cam.setPointerCapture(e.pointerId);CAM.drag=camPt(e)});
 cam.addEventListener('pointermove',e=>{if(!CAM.drag)return;const[a,b]=CAM.drag,[x,y]=camPt(e);CAM.rect={x:Math.max(0,Math.min(a,x)),y:Math.max(0,Math.min(b,y)),w:Math.abs(x-a),h:Math.abs(y-b)};camDraw()});
 cam.addEventListener('pointerup',()=>{CAM.drag=null;if(CAM.rect&&(CAM.rect.w<20||CAM.rect.h<10))CAM.rect={x:0,y:0,w:CAM.src.width,h:CAM.src.height};camDraw()});
 $('#v-tariffs').addEventListener('change',e=>{const d=e.target.dataset;if(d.band!=null){const b=S.tariff.bands[+d.band];b[d.k]=clamp(parseFloat(e.target.value)||0,0,d.k==='r'?1000:24);S.tariff.bands.sort((a,b)=>a.f-b.f);$('#bandTbl').innerHTML=''}
  else if(d.mult){S.tariff.mult[d.mult]=Math.max(0,parseFloat(e.target.value)||0)}else if(e.target.id==='freeMin')S.tariff.free=clamp(parseInt(e.target.value)||0,0,120);e.target.blur&&d.band!=null&&e.target.blur();render()});
 $('#chatForm').addEventListener('submit',e=>{e.preventDefault();const v=$('#chatIn').value.trim();if(v){sendChat(v);$('#chatIn').value=''}});
 $('#v-ai').addEventListener('input',e=>{const k=e.target.dataset.ai;if(!k)return;const v=e.target.type==='checkbox'?e.target.checked:e.target.value;
  if(k==='from'||k==='to'){AIS[k]=v;aiSearch()}else if(k==='nlp'){AIS.nlp=v;aiNlp()}
  else{const[g,f]=k.split('.');AIS[g][f]=e.target.type==='range'?+v:(f==='dow'?+v:v);if(g==='kb'){$('#kbOccV').textContent=pct(AIS.kb.occ);$('#kbConfV').textContent=pct(AIS.kb.conf);aiKb()}if(g==='bn')aiBn();if(g==='ml'){$('#mlKV').textContent=AIS.ml.k;aiMl()}}});
 matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{renderTop()});
 window.addEventListener('resize',()=>document.documentElement.style.setProperty('--toph',$('#top').offsetHeight+'px'));
}
function sendChat(text){S.chat.push({w:'u',x:text});const h=chatHandle(text);S.chat.push({w:'b',h});if(S.chat.length>40)S.chat.splice(0,S.chat.length-40);render()}

/* ================= START ================= */
S=load();if(!S)seed(null);
if(S.theme)document.documentElement.dataset.theme=S.theme;
/* Keep the chosen theme even if the page that hosts the app rewrites data-theme. */
new MutationObserver(()=>{const r=document.documentElement;if(S.theme&&r.dataset.theme!==S.theme){r.dataset.theme=S.theme;renderTop()}}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
mlEvaluate();applyI18n();bind();go();
setInterval(()=>{if(document.hidden)return;const m=new Date(now()).getMinutes();if(m!==renderTop.m){renderTop.m=m;if(VIEW==='dashboard'||VIEW==='lot')render();else renderTop()}},5000);
nnTrain(()=>{nnStatus();if(VIEW==='ai')aiNn()});
