/* Operations: no-show checks, entry and exit at the gate, creating bookings and the traffic simulator. */
function tick(){const tm=now();for(const r of S.res){if(r.status==='booked'){const hold=holdMin(r);if(tm>r.start+hold*MIN){r.status='noshow';logEv('noshow',{plate:r.plate,spot:r.spot,hold},r.start+hold*MIN)}}}}

function doEntry(plate0,conf,force){const tm=now(),plate=normPlate(plate0);if(!plate)return{err:'bad_plate'};
 const v=S.veh[plate],inside=!!activeSes(plate);
 const res=S.res.filter(r=>r.plate===plate&&r.status==='booked'&&r.start-3*HOUR<=tm&&tm<=r.end).sort((a,b)=>Math.abs(a.start-tm)-Math.abs(b.start-tm))[0]||null;
 const delta=res?Math.round((tm-res.start)/MIN):null,resFree=res?!S.ses.some(s=>s.spot===res.spot&&!s.exit):false;
 const{f,fired}=infer({known:!!v,role:v?.role||'guest',permit:!!v?.permit,ev:!!v?.ev,hasRes:!!res,delta,resFree,occ:occNow(),conf:force?1:conf,inside});
 let spot=null;if(f.decision!=='deny'){spot=f.useRes?res.spot:pickSpot(f,tm);if(!spot){f.decision='deny';f.reason='full'}}
 const out={plate,f,fired,spot,res,delta,v,tm};
 if(f.decision==='admit'){S.ses.push({id:S.seq++,plate,spot,entry:tm,role:f.role,resId:res?res.id:null,delta});
  if(res){res.status='arrived';res.arr=delta;res.spot=spot}
  logEv('in',{plate,spot});out.route=routeTo(spot);out.ucs=routeTo(spot,ENT,false);ROUTE=out.route}
 return out}
function exitQuote(plate0){const plate=normPlate(plate0);if(!plate)return{err:'bad_plate'};const s=activeSes(plate);if(!s)return{err:'not_inside'};
 const tm=now(),role=s.role||roleOf(plate);return{plate,s,role,fee:calcFee(s.entry,tm,role),tm}}
function doExit(q,method){const s=q.s;s.exit=now();s.fee=calcFee(s.entry,s.exit,q.role).total;s.paid=true;s.pay=method;
 const r=S.res.find(x=>x.id===s.resId);if(r)r.status='completed';logEv('out',{plate:s.plate,spot:s.spot,fee:gel(s.fee)});if(ROUTE&&ROUTE.spot===s.spot)ROUTE=null}
function makeRes(d){const r={id:S.seq++,status:'booked',created:now(),...d};r.spot=bestSpotFor(r);if(!r.spot)return null;S.res.push(r);logEv('res',{plate:r.plate,spot:r.spot,when:when(r.start,'en')});return r}
function simulate(){const r=Math.random;
 for(let i=0;i<6;i++){S.offset+=5*MIN;const tm=now();
  for(const res of S.res.filter(x=>x.status==='booked'&&x.start<=tm+10*MIN)){
   if(res._d==null){const p=arrivalP(res),u=r();res._d=u<p.ontime?'ontime':u<p.ontime+p.late?'late':'noshow';res._l=res._d==='ontime'?Math.round((r()-.6)*8):Math.round(8+r()*22)}
   if(res._d!=='noshow'&&tm>=res.start+res._l*MIN)doEntry(res.plate,1)}
  const h=new Date(tm).getHours()+new Date(tm).getMinutes()/60,target=synthMean(new Date(tm).getDay(),h,S.weather!=='sunny')*SPOTS.length*.9,act=S.ses.filter(s=>!s.exit);
  if(act.length<target-1){const k=1+(r()*3|0);for(let j=0;j<k;j++)doEntry(randPlate(r),.95)}
  else{const k=1+(r()*2|0);for(let j=0;j<k&&act.length;j++){const old=act.filter(x=>tm-x.entry>45*MIN);if(!old.length)break;const s=old[r()*old.length|0];act.splice(act.indexOf(s),1);const q=exitQuote(s.plate);if(!q.err)doExit(q,'card')}}
  tick()}
 ROUTE=null}
