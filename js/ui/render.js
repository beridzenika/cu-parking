/* Rendering and routing: theme, language, header clock, hash routes between views. */
/* ================= RENDER ================= */
function effTheme(){return S.theme||document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}
function applyI18n(){document.documentElement.lang=S.lang;$$('[data-i18n]').forEach(el=>{el.textContent=t(el.dataset.i18n)});$('#chatIn').placeholder=t('chat_ph')}
function renderTop(){const d=new Date(now());$('#clk').textContent=hm(now());$('#clkd').textContent=t('dow_'+d.getDay())+' '+pad(d.getDate())+'.'+pad(d.getMonth()+1);
 $$('[data-lang]').forEach(b=>b.classList.toggle('on',b.dataset.lang===S.lang));const dk=effTheme()==='dark';$('#themeLbl').textContent=dk?t('light'):t('dark');$('#themeIc').innerHTML=dk?'<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8"/>':'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>';
 document.documentElement.style.setProperty('--toph',$('#top').offsetHeight+'px')}
function render(){tick();renderTop();try{RV[VIEW]()}catch(e){console.error(e)}save()}
function go(){const h=location.hash.slice(1);VIEW=VIEWS.includes(h)?h:'dashboard';$$('.view').forEach(v=>v.classList.toggle('on',v.id==='v-'+VIEW));$$('#nav a').forEach(a=>a.classList.toggle('on',a.dataset.v===VIEW));render()}
