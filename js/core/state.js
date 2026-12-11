/* App state: demo vehicles, saving to localStorage, the activity log and the live status of every bay. */
/* ---------- state ---------- */
const KEY='cuParking.v2';
const VEH=[['GG-104-ST','Nino Beridze','student'],['LK-552-MM','Giorgi Kapanadze','staff'],['VV-777-IP','Visiting delegation','vip'],['EV-220-EC','Ana Lomidze','staff',0,1],['DP-318-AA','Levan Gelashvili','student',1],['ZX-901-QA','Mariam Tsiklauri','student'],['KT-640-BR','Dato Maisuradze','guest'],['RS-273-NL','Tamar Japaridze','staff'],['SA-415-BA','Saba Abashidze','student'],['MN-860-TT','Elene Chikovani','student'],['WW-350-PL','Irakli Natsvlishvili','vip'],['TK-208-EV','Keti Dolidze','student',0,1]];
function baseState(){return{v:2,lang:(navigator.language||'').toLowerCase().startsWith('ka')?'ka':'en',theme:null,offset:0,weather:'sunny',exam:false,veh:{},res:[],ses:[],ev:[],seq:1,
 tariff:{bands:[{f:0,t:8,r:.5},{f:8,t:13,r:3},{f:13,t:18,r:2},{f:18,t:24,r:1}],mult:{student:.5,staff:0,guest:1,vip:1.5},free:15},chat:[],pend:null,opt:null}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
function load(){try{const j=JSON.parse(localStorage.getItem(KEY));if(j&&j.v===2&&Array.isArray(j.res))return j}catch(e){}return null}
function logEv(k,p,at){S.ev.unshift({t:at??now(),k,p});S.ev.sort((a,b)=>b.t-a.t);if(S.ev.length>80)S.ev.length=80}

/* ---------- spot status ---------- */
const activeSes=plate=>S.ses.find(s=>s.plate===plate&&!s.exit);
function spotStatus(id,tm=now()){const s=S.ses.find(x=>x.spot===id&&!x.exit);if(s)return{st:'o',s};
 const r=S.res.find(x=>x.spot===id&&x.status==='booked'&&tm>=x.start-30*MIN&&tm<=x.end);if(r)return{st:'r',r};return{st:'f'}}
const occupiedCount=()=>S.ses.filter(s=>!s.exit).length;
const occNow=()=>occupiedCount()/SPOTS.length;
const roleOf=plate=>S.veh[plate]?.role||'guest';
