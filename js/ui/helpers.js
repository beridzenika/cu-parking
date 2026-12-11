/* UI helpers: view state, small render helpers, toast and modal. */
/* ================= VIEW HELPERS ================= */
let VIEW='dashboard',ROUTE=null,SEL=null,RF='up',LASTNLP=null,LASTGATE=null,LASTOCR=null;
const RV={};
const VIEWS=['dashboard','lot','reservations','gate','tariffs','assistant','ai'];
const ICON_DIS='<svg width="9" height="9" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="8" cy="2.4" r="1.8"/><path d="M6.8 5h2.4v3.6h3.4l1.6 4.4-1.6.6-1.2-3.2H6.8z"/><path d="M5.2 7.2a4.4 4.4 0 1 0 6.2 6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
const tagOf=ty=>ty==='vip'?'VIP':ty==='ev'?'EV':ty==='dis'?ICON_DIS:'';
const legendHTML=()=>`<span><i class="sw f"></i>${t('st_f')}</span><span><i class="sw r"></i>${t('st_r')}</span><span><i class="sw o"></i>${t('st_o')}</span><span><i class="sw p"></i>${t('lg_route')}</span><span><b>VIP</b></span><span><b>EV</b>&nbsp;${t('ty_ev')}</span><span>${ICON_DIS.replace(/"9"/g,'"14"')}${t('ty_dis')}</span>`;
const pBar=p=>`<div class="pbar" role="img" aria-label="${esc(t('p_on')+' '+pct(p.ontime)+', '+t('p_late')+' '+pct(p.late)+', '+t('p_noshow')+' '+pct(p.noshow))}"><i style="width:${p.ontime*100}%;background:var(--free)"></i><i style="width:${p.late*100}%;background:var(--res)"></i><i style="width:${p.noshow*100}%;background:var(--occ)"></i></div>`;
const opts=(arr,val,lab)=>arr.map(v=>`<option value="${esc(v)}"${String(v)===String(val)?' selected':''}>${esc(lab(v))}</option>`).join('');
function fillSel(sel,arr,lab){const el=$(sel),v=el.value;el.innerHTML=opts(arr,v||arr[0],lab);if(v&&arr.map(String).includes(v))el.value=v}
function toast(msg){const e=$('#toast');e.textContent=msg;e.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>e.classList.remove('on'),2800)}
function modal(html){$('#mbox').innerHTML=html;$('#modal').hidden=false;const b=$('#mbox button');b&&b.focus()}
function closeModal(){$('#modal').hidden=true}
const hourNow=()=>{const d=new Date(now());return d.getHours()+d.getMinutes()/60};
const roleLab=r=>t('role_'+r),needLab=n=>t('need_'+n),typeLab=x=>t('ty_'+x);

/* On phones, tables with class .stack show each cell with its column name. */
new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true});
