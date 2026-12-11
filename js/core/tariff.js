/* Tariffs: fee calculation minute by minute across time-of-day bands, with role multipliers. */
function calcFee(a,b,role){const T=S.tariff,mins=Math.max(0,Math.round((b-a)/MIN)),mult=T.mult[role]??1;
 if(mins<=T.free)return{mins,parts:[],sub:0,mult,total:0,free:true};
 const parts=T.bands.map(x=>({...x,m:0,amt:0}));
 for(let i=0;i<Math.min(mins,7*1440);i++){const h=new Date(a+i*MIN).getHours(),p=parts.find(x=>h>=x.f&&h<x.t);if(p){p.m++;p.amt+=p.r/60}}
 const sub=parts.reduce((s,x)=>s+x.amt,0);return{mins,parts:parts.filter(x=>x.m),sub,mult,total:Math.ceil(sub*mult*10-1e-9)/10}}
const rateAt=ms=>{const h=new Date(ms).getHours();return S.tariff.bands.find(x=>h>=x.f&&h<x.t)?.r??0};
function durTxt(ms){const m=Math.max(0,Math.round(ms/MIN));return Math.floor(m/60)+' '+t('h')+' '+pad(m%60)+' '+t('m')}
