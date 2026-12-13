/* ================= UI ================= */
const LS={get(k,d){try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let S=GQ.newGame(),hist=[],ui={sel:null,mode:null,msg:'',err:false,tests:'',start:true,first:true,aiStop:false,paused:false,speed:LS.get('gq.speed','normal'),fs:LS.get('gq.fs',16),cs:LS.get('gq.cs',1),hc:LS.get('gq.hc',false),swp:LS.get('gq.swp',true),drawer:false,pile:null,tab:'log',debug:false,winDismissed:false,winShown:false,
 setup:{mode:'manual',seat:'ai1',th:GQ.DEF.threshold,sc:GQ.DEF.tpScale,en:true,dm:GQ.DEF.destMax,pt:GQ.DEF.p2Treasure,bc:GQ.DEF.bgCap,cry:0,lv:'smart',ss:true,as:GQ.DEF.atkSafe,ft:GQ.DEF.flatTp,ir:GQ.DEF.instRecover,d0:'mordanis',d1:'mordanis'},focusSel:'#su-first'};
const $=id=>document.getElementById(id),esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const isAI=i=>!!(S.ai&&S.ai.seats&&S.ai.seats[i]),anyAI=()=>isAI(0)||isAI(1);
const safeFind=id=>{try{return GQ.find(S,id)}catch(e){return null}};
/* Layout: Auto = phone-sized portrait screens get the mobile layout; Menu > Display can force Desktop or Mobile */
function isMobile(){const m=LS.get('gq.layout','auto');if(m==='mobile')return true;if(m==='desktop')return false;return innerWidth<=700||(matchMedia('(pointer:coarse)').matches&&innerWidth<=900&&innerHeight>innerWidth)}
function applyLayout(){const m=isMobile(),b=document.body;if(b.classList.contains('mob')===m)return false;b.classList.toggle('mob',m);return true}
const ICON_EYE='<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></g></svg>';
const INSP=c=>document.body.classList.contains('mob')?`<button type="button" class="sq lbl" data-insp="${c.id}" aria-label="Inspect ${esc(c.cap?(c.fn||c.cn):c.name)}">${ICON_EYE}<span>Inspect</span></button>`:'';
function applyPrefs(){applyLayout();const r=document.documentElement;r.style.fontSize=ui.fs+'px';r.setAttribute('data-contrast',ui.hc?'high':'normal');r.style.setProperty('--cs',ui.cs)}

const AIT=()=>S.ai&&S.ai.lvl==='remote'?'':' (AI)';
