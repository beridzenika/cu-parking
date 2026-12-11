/* The lot map: draws the courtyard, bays, routes and explored cells as SVG. */
let LOTBASE={};
function lotBase(){if(LOTBASE[S.lang])return LOTBASE[S.lang];const tr=mulberry(5);let s='';
 for(let x=4;x<960;x+=22){if(x>440&&x<530)continue;const deep=x>=625&&x<955,y=deep?26+tr()*22:6+tr()*10+drop(x);if(drop(x)>16)s+=`<circle cx="${x+tr()*8}" cy="${4+tr()*drop(x)*.6}" r="${13+tr()*7}" fill="${tr()<.5?'#2e6638':'#3b7845'}"/>`;s+=`<circle cx="${x+tr()*8}" cy="${y}" r="${(deep?18:13)+tr()*7}" fill="${tr()<.5?'#2e6638':'#3b7845'}"/>`}
 s+='<path d="M10 73L465 28V0H515V28H630V73H958V294H10Z" fill="#383b40"/><path d="M10 73L465 28M515 28H630V73H958V294" fill="none" stroke="#d6d8db" stroke-width="2.5"/>';
 s+='<path d="M40 168H930M490 6V168" fill="none" stroke="rgb(255 255 255/.3)" stroke-width="2" stroke-dasharray="12 9"/>';
 s+='<path d="M0 294H1020V330H0Z" fill="#c4674c"/><path d="M0 311H1020" stroke="#a24f39" stroke-width="2"/>';
 s+='<path d="M395 294V232Q395 210 418 210H552Q575 210 575 232V294Z" fill="#c96c50" stroke="#a24f39" stroke-width="2"/><path d="M485 252L418 212M485 252L552 212M485 252L397 262M485 252L573 262M485 252V212" stroke="#a24f39" stroke-width="1.5"/>';
 s+=`<rect x="470" y="196" width="30" height="16" rx="4" fill="#ffa000"/><text x="485" y="208" text-anchor="middle" font-size="10" font-weight="800" fill="#14161a">CU</text>`;
 s+=`<text x="200" y="324" font-size="11" font-weight="700" fill="#fff" opacity=".85">${esc(t('bld'))}</text><text x="660" y="324" font-size="11" font-weight="700" fill="#fff" opacity=".85">${esc(t('bld'))}</text>`;
 s+=`<rect x="525" y="34" width="66" height="32" rx="4" fill="#336699" stroke="#fff" stroke-width="1.5"/><text x="558" y="47" text-anchor="middle" font-size="9" font-weight="800" fill="#fff">${esc(t('in'))} ↓</text><text x="558" y="60" text-anchor="middle" font-size="9" font-weight="800" fill="#fff">${esc(t('out'))} ↑</text>`;
 return LOTBASE[S.lang]=s}
function lotHTML(o={}){const tm=now(),rt=o.route;let s=`<svg viewBox="0 0 ${VW} ${VH}" role="img" aria-label="${esc(t('map_h'))}">`+lotBase();
 if(o.explored&&rt&&rt.closed)for(const k of rt.closed){if(rt.cells.has(k))continue;const r=Math.floor(k/GW),c=k%GW;s+=`<rect class="xp" x="${c*CS+2}" y="${r*CS+2}" width="${CS-4}" height="${CS-4}" rx="3"/>`}
 if(rt&&rt.path){const sp=SP[rt.spot],pts=rt.path.map(([r,c])=>(c*CS+10)+','+(r*CS+10));pts.push(sp.mx.toFixed(1)+','+sp.my.toFixed(1));s+=`<polyline class="rt" points="${pts.join(' ')}"/>`;const[r0,c0]=rt.path[0];s+=`<circle cx="${c0*CS+10}" cy="${r0*CS+10}" r="6" fill="#ffa000" stroke="#fff" stroke-width="2"/>`}
 for(const sp of SPOTS){const st=spotStatus(sp.id,tm),dim=o.filter&&!o.filter(sp,st.st),cls=['bay',st.st];if(dim)cls.push('dim');if(rt&&rt.spot===sp.id)cls.push('tgt');if(o.sel===sp.id)cls.push('sel');
  const who=st.st==='o'?st.s.plate:st.st==='r'?st.r.plate:'',tip=esc(`${sp.id} · ${t('ty_'+sp.type)} · ${t('st_'+st.st)}${who?' · '+who:''}`),tag=sp.type==='vip'?'VIP':sp.type==='ev'?'EV':'';
  let lab;if(sp.kind==='par')lab=(sp.type==='dis'?`<use href="#icDis" x="${sp.cx-26}" y="${sp.cy-7}" width="13" height="13"/>`:tag?`<text class="tg" x="${sp.cx-18}" y="${sp.cy+3.5}">${tag}</text>`:'')+`<text x="${sp.cx+(sp.type!=='reg'?8:0)}" y="${sp.cy+3.5}">${sp.id}</text>`;
  else lab=(tag?`<text class="tg" x="${sp.cx}" y="${sp.cy-8}">${tag}</text>`:'')+`<text x="${sp.cx}" y="${sp.cy+(tag?6:3.5)}">${sp.id}</text>`;
  if(sp.z==='A'&&sp.kind==='par')lab=`<g transform="rotate(${sp.deg-90} ${sp.cx.toFixed(1)} ${sp.cy.toFixed(1)})">${lab}</g>`;
  s+=`<g class="${cls.join(' ')}" data-spot="${sp.id}" tabindex="0" role="button" aria-label="${tip}"><title>${tip}</title><rect x="${-sp.W/2}" y="${-sp.L/2}" width="${sp.W}" height="${sp.L}" rx="3" transform="translate(${sp.cx.toFixed(1)} ${sp.cy.toFixed(1)}) rotate(${sp.deg})"/>${lab}</g>`}
 return s+'</svg>'}
