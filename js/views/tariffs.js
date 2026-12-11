/* View: tariffs editor and fee calculator. */
RV.tariffs=()=>{const T=S.tariff,mx=Math.max(...T.bands.map(b=>b.r),.01),hn=new Date(now()).getHours();
 $('#dayband').innerHTML=Array.from({length:24},(_,h)=>{const b=T.bands.find(x=>h>=x.f&&h<x.t),r=b?b.r:0;return`<div class="${h===hn?'now':''}" style="height:${18+r/mx*74}px;opacity:${.35+.65*r/mx}" title="${pad(h)}:00 · ${r} ₾">${r}</div>`}).join('');
 $('#dayband').style.alignItems='end';$('#hrs').innerHTML=Array.from({length:24},(_,h)=>`<span>${pad(h)}</span>`).join('');
 $('#rateNow').textContent=t('rate_now',{r:gel(rateAt(now()))});
 if(!$('#bandTbl').contains(document.activeElement))$('#bandTbl').innerHTML=`<thead><tr><th>${t('from')}</th><th>${t('to')}</th><th>₾ / ${t('h')}</th><th></th></tr></thead><tbody>${T.bands.map((b,i)=>`<tr><td><input type="number" min="0" max="23" value="${b.f}" data-band="${i}" data-k="f" aria-label="${t('from')}"></td><td><input type="number" min="1" max="24" value="${b.t}" data-band="${i}" data-k="t" aria-label="${t('to')}"></td><td><input type="number" min="0" step="0.1" value="${b.r}" data-band="${i}" data-k="r" aria-label="₾"></td><td><button class="btn sm warn" type="button" data-delband="${i}" aria-label="${t('remove')}">×</button></td></tr>`).join('')}</tbody>`;
 const cov=new Array(24).fill(0);for(const b of T.bands)for(let h=b.f;h<b.t;h++)if(h>=0&&h<24)cov[h]++;const gaps=cov.map((v,h)=>v!==1?h:-1).filter(h=>h>=0);
 $('#bandWarn').textContent=gaps.length?t('band_warn',{h:gaps.map(h=>pad(h)).join(', ')}):'';
 if(!$('#mults').contains(document.activeElement))$('#mults').innerHTML=ROLES.map(r=>`<label><span>${roleLab(r)}</span><input type="number" min="0" step="0.1" value="${T.mult[r]}" data-mult="${r}"></label>`).join('');
 if(document.activeElement!==$('#freeMin'))$('#freeMin').value=T.free;
 fillSel('#cRole',ROLES,roleLab);const toLocal=ms=>{const d=new Date(ms);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes())};
 if(!$('#cIn').value){$('#cIn').value=toLocal(dayStart(now())+9*HOUR);$('#cOut').value=toLocal(dayStart(now())+14.5*HOUR)}
 const a=new Date($('#cIn').value).getTime(),b=new Date($('#cOut').value).getTime();
 if(!(b>a)){$('#calcOut').innerHTML=`<p class="warn">${t('calc_bad')}</p>`;return}
 const q={plate:'',s:{entry:a,spot:'—'},role:$('#cRole').value,fee:calcFee(a,b,$('#cRole').value),tm:b};
 $('#calcOut').innerHTML=gateExitHTML(q).replace(/<div class="acts"><span class="plate">.*?<\/div>/,'').replace(/<div class="acts"><button[\s\S]*?<\/div><\/div>$/,'</div>')};
