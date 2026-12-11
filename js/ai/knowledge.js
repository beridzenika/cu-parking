/* AI 2 · KNOWLEDGE — IF-THEN rule base with forward chaining; also picks spots that the rules allow. */
/* ===== 2. KNOWLEDGE: rule base + forward chaining ===== */
const RULES=[
 {id:'R1',if:f=>!f.known&&f.role!=='guest',then:f=>{f.role='guest'}},
 {id:'R2',if:f=>true,then:f=>{f.allowed.add('reg')}},
 {id:'R3',if:f=>f.role==='vip',then:f=>{f.allowed.add('vip');f.prefer='vip'}},
 {id:'R4',if:f=>f.permit,then:f=>{f.allowed.add('dis');f.prefer='dis'}},
 {id:'R5',if:f=>f.ev&&!f.permit,then:f=>{f.allowed.add('ev');f.prefer=f.prefer||'ev'}},
 {id:'R6',if:f=>f.hasRes&&f.delta<-5,then:f=>{f.arrival='early'}},
 {id:'R7',if:f=>f.hasRes&&f.delta>5,then:f=>{f.arrival='late'}},
 {id:'R8',if:f=>f.hasRes&&Math.abs(f.delta)<=5,then:f=>{f.arrival='ontime'}},
 {id:'R9',if:f=>f.hasRes&&f.resFree,then:f=>{f.useRes=true}},
 {id:'R10',if:f=>!f.hasRes&&f.role==='guest'&&f.occ>=.9,then:f=>{f.decision='deny';f.reason='full_guest'}},
 {id:'R11',if:f=>f.conf!=null&&f.conf<.6&&f.decision!=='deny',then:f=>{f.decision='confirm';f.reason='low_conf'}},
 {id:'R12',if:f=>f.inside,then:f=>{f.decision='deny';f.reason='inside'}}
];
function infer(facts){const f={allowed:new Set(),prefer:null,decision:'admit',arrival:null,useRes:false,known:true,role:'guest',...facts};const fired=[];let changed=true;
 while(changed){changed=false;for(const r of RULES){if(!fired.includes(r.id)&&r.if(f)){r.then(f);fired.push(r.id);changed=true}}}
 return{f,fired}}
const typeCost=(sp,prefer,wt=1)=>WALK[sp.id]*wt+(prefer&&sp.type!==prefer?6:0);
function pickSpot(f,tm){let best=null,bc=1e9;for(const sp of SPOTS){if(!f.allowed.has(sp.type))continue;if(spotStatus(sp.id,tm).st!=='f')continue;
 if(S.res.some(r=>r.spot===sp.id&&r.status==='booked'&&r.start-30*MIN<tm+3*HOUR&&r.end>tm))continue;const c=typeCost(sp,f.prefer);if(c<bc){bc=c;best=sp.id}}return best}
function resFacts(r){const v=S.veh[r.plate];return infer({known:true,role:r.role,permit:r.needs==='dis'||!!v?.permit,ev:r.needs==='ev'||!!v?.ev}).f}
const overlap=(a,b)=>a.start-30*MIN<b.end&&b.start-30*MIN<a.end;
function canHold(spotId,r,ignoreId){const tm=now();
 if(r.start<tm+2*HOUR&&S.ses.some(s=>s.spot===spotId&&!s.exit))return false;
 return !S.res.some(o=>o.id!==ignoreId&&o.spot===spotId&&(o.status==='booked'||o.status==='arrived')&&overlap(o,r))}
function bestSpotFor(r,ignoreId){const f=resFacts(r);let best=null,bc=1e9;const wt=(r.role==='vip'||r.needs==='dis')?2:1;
 for(const sp of SPOTS){if(!f.allowed.has(sp.type)||!canHold(sp.id,r,ignoreId))continue;const c=typeCost(sp,f.prefer,wt);if(c<bc){bc=c;best=sp.id}}return best}
