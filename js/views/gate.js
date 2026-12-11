/* View: entry/exit gate — photo upload, plate reading, decisions, payment. */
RV.gate=()=>{const sel=$('#genFor'),v=sel.value,tm=now();const up=S.res.filter(r=>r.status==='booked'&&r.start<tm+3*HOUR).sort((a,b)=>a.start-b.start).map(r=>r.plate);const inside=Object.keys(S.veh).filter(p=>activeSes(p));
 sel.innerHTML=`<option value="">${t('gen_random')}</option>${up.length?`<optgroup label="${esc(t('gen_booked'))}">${up.map(p=>`<option>${p}</option>`).join('')}</optgroup>`:''}${inside.length?`<optgroup label="${esc(t('gen_inside'))}">${inside.map(p=>`<option>${p}</option>`).join('')}</optgroup>`:''}`;if(v)sel.value=v;
 $('#plates').innerHTML=Object.keys(S.veh).map(p=>`<option value="${p}">${esc(S.veh[p].name)}</option>`).join('');
 nnStatus();camDraw();if(LASTOCR)renderOCR(LASTOCR);if(LASTGATE)$('#gateOut').innerHTML=LASTGATE();
 $('#map-gate').innerHTML=lotHTML({route:ROUTE});$('#gateRoute').innerHTML=ROUTE?t('route_note',{n:ROUTE.len-1,e:ROUTE.explored}):t('route_none')};
function nnStatus(){const e=$('#nnStat');if(!e)return;e.textContent=NN.ready?t('nn_ready',{a:pct(NN.val)}):NN.training?t('nn_training',{e:NN.ep,n:NN.EP}):t('nn_wait');$('#readBtn').disabled=!NN.ready}
/* camera / upload canvas */
const CAM={src:null,rect:null,drag:null};
function camDraw(){const c=$('#cam'),g=c.getContext('2d');if(!CAM.src){c.width=640;c.height=240;g.fillStyle=getComputedStyle(document.body).getPropertyValue('--sunk')||'#eee';g.fillRect(0,0,640,240);g.fillStyle='#888';g.font='600 18px "Noto Sans", "Noto Sans Georgian", sans-serif';g.textAlign='center';g.fillText(t('cam_empty'),320,126);return}
 const s=CAM.src;if(c.width!==s.width||c.height!==s.height){c.width=s.width;c.height=s.height}g.drawImage(s,0,0);const r=CAM.rect;
 if(r){g.fillStyle='rgba(0,0,0,.45)';g.fillRect(0,0,c.width,r.y);g.fillRect(0,r.y+r.h,c.width,c.height-r.y-r.h);g.fillRect(0,r.y,r.x,r.h);g.fillRect(r.x+r.w,r.y,c.width-r.x-r.w,r.h);g.strokeStyle='#ffa000';g.lineWidth=Math.max(2,c.width/220);g.strokeRect(r.x,r.y,r.w,r.h)}}
function camPt(e){const c=$('#cam'),b=c.getBoundingClientRect();return[(e.clientX-b.left)*c.width/b.width,(e.clientY-b.top)*c.height/b.height]}
function makePlateImage(text){const r=Math.random,W=760,H=300,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');
 const grd=g.createLinearGradient(0,0,0,H);grd.addColorStop(0,'#5d6672');grd.addColorStop(1,'#2c3138');g.fillStyle=grd;g.fillRect(0,0,W,H);
 g.fillStyle='#1d2126';g.fillRect(0,H*.72,W,H*.28);g.save();g.translate(W/2+(r()-.5)*30,H/2+(r()-.5)*16);g.rotate((r()-.5)*.05);
 const pw=520,ph=112;g.fillStyle='#000';g.beginPath();g.roundRect(-pw/2-4,-ph/2-4,pw+8,ph+8,12);g.fill();g.fillStyle='#fdfdfb';g.beginPath();g.roundRect(-pw/2,-ph/2,pw,ph,9);g.fill();
 g.fillStyle='#1a49b0';g.fillRect(-pw/2+4,-ph/2+4,52,ph-8);g.fillStyle='#fff';g.fillRect(-pw/2+12,-ph/2+14,36,24);g.fillStyle='#d5202b';g.fillRect(-pw/2+27,-ph/2+14,6,24);g.fillRect(-pw/2+12,-ph/2+23,36,6);
 g.fillStyle='#fff';g.font='800 22px "Noto Sans", sans-serif';g.textAlign='center';g.fillText('GE',-pw/2+30,ph/2-16);
 g.fillStyle='#111';g.font='800 84px "Noto Sans", Arial, sans-serif';g.textBaseline='middle';g.textAlign='left';const gap=7,ws=[...text].map(ch=>g.measureText(ch).width),tw=ws.reduce((a,b)=>a+b,0)+gap*(text.length-1),k=Math.min(1,(pw-96)/tw);g.save();g.translate(28-tw*k/2,4);g.scale(k,1);let x=0;[...text].forEach((ch,i)=>{g.fillText(ch,x,0);x+=ws[i]+gap});g.restore();g.restore();
 const id=g.getImageData(0,0,W,H),d=id.data;for(let i=0;i<d.length;i+=4){const n=(r()-.5)*28;d[i]+=n;d[i+1]+=n;d[i+2]+=n}g.putImageData(id,0,0);
 const cx=W/2,cy=H/2;return{c,rect:{x:cx-pw/2-30,y:cy-ph/2-22,w:pw+60,h:ph+44}}}
function renderOCR(o){if(!o.chars.length){$('#ocrOut').innerHTML=`<p class="warn">${t('ocr_none')}</p>`;return}
 const lo=o.conf<.6;$('#ocrOut').innerHTML=`<div class="ocr"><canvas id="ocrDbg"></canvas><div class="chars">${o.chars.map((c,i)=>`<div class="${c.p<.6?'lo':''}"><canvas width="16" height="16" data-vec="${i}"></canvas><b>${esc(c.ch)}</b><small>${pct(c.p)}</small></div>`).join('')}</div>
 <p>${t('ocr_result')}: <span class="plate">${esc(o.plate)}</span> · ${t('ocr_conf')} ${pct(o.conf)}${o.seven?' · '+t('ocr_format'):''}</p>${lo?`<p class="warn">${t('ocr_low')}</p>`:''}</div>`;
 const dc=$('#ocrDbg');dc.width=o.W;dc.height=o.H;const g=dc.getContext('2d'),im=g.createImageData(o.W,o.H);for(let i=0;i<o.W*o.H;i++){const v=o.B[i]?0:255;im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=v;im.data[i*4+3]=255}g.putImageData(im,0,0);
 g.strokeStyle='#336699';g.lineWidth=2;g.font='bold 14px "Noto Sans", sans-serif';g.fillStyle='#d5202b';for(const c of o.chars){const[x0,y0,x1,y1]=c.box;g.strokeRect(x0-1,y0-1,x1-x0+3,y1-y0+3)}
 $$('[data-vec]').forEach(cv=>drawVec(cv,o.chars[+cv.dataset.vec].v))}
function drawVec(cv,v){const g=cv.getContext('2d'),im=g.createImageData(16,16);for(let i=0;i<256;i++){const x=v[i]*255|0;im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=x;im.data[i*4+3]=255}g.putImageData(im,0,0)}
function gateEntryHTML(o){if(o.err)return`<p class="warn">${t('err_'+o.err)}</p>`;const f=o.f;
 const arr=o.res?`<p>${t('booked_for',{t:hm(o.res.start)})} · ${t('arrived_at',{t:hm(o.tm)})} → <span class="st ${f.arrival}">${t('arr_'+f.arrival,{m:Math.abs(o.delta)})}</span></p>`:`<p class="note">${t('no_booking')}</p>`;
 return`<div class="decision"><div class="acts"><span class="plate">${esc(o.plate)}</span><span class="st ${f.decision}">${t('dec_'+f.decision)}</span>${f.reason?`<span class="note" style="margin:0">${t('why_'+f.reason)}</span>`:''}</div>
 ${f.decision==='admit'?`<div class="bigspot"><b>${o.spot}</b><div>${typeLab(SP[o.spot].type)}<br><small class="note">${t('walk_v',{m:metres(o.spot)})}</small></div></div>`:''}${arr}
 ${f.decision==='confirm'?`<div class="acts"><button class="btn pri" type="button" data-confirm="${o.plate}">${t('confirm_admit')}</button></div>`:''}
 ${o.route?`<p class="note">${t('astar_vs',{a:o.route.explored,u:o.ucs.explored,n:o.route.len-1})}</p>`:''}
 <h3>${t('why')}</h3><ol class="trace">${o.fired.map(id=>`<li><b>${id}</b><span>${t('rule_'+id)}</span></li>`).join('')}</ol></div>`}
function gateExitHTML(q){if(q.err)return`<p class="warn">${t('err_'+q.err)}</p>`;const fe=q.fee;
 return`<div class="decision"><div class="acts"><span class="plate">${esc(q.plate)}</span><span class="st o">${t('spot')} ${q.s.spot}</span></div><p>${t('stay',{a:hm(q.s.entry),b:hm(q.tm),d:durTxt(q.tm-q.s.entry)})}</p>
 <table class="fee">${fe.free?`<tr><td>${t('within_free',{m:S.tariff.free})}</td><td class="num">0.00 ₾</td></tr>`:fe.parts.map(p=>`<tr><td>${pad(p.f)}:00–${pad(p.t%24)}:00 · ${p.r} ₾/${t('h')} × ${p.m} ${t('m')}</td><td class="num">${gel(p.amt)}</td></tr>`).join('')+`<tr><td>${t('role_mult',{r:roleLab(q.role)})}</td><td class="num">× ${fe.mult}</td></tr>`}<tr><td>${t('total')}</td><td class="num">${gel(fe.total)}</td></tr></table>
 <div class="acts"><button class="btn pri" type="button" data-pay="${q.plate}">${t('pay_sim')}</button><span class="tag sim">${t('simulated')}</span></div></div>`}
