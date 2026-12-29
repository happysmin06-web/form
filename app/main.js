/* 근력앱: 운동하는 동안 보는 것. 오늘 할 운동을 지도의 길과 순서대로 안내하고, 운동마다 갈 곳 · 챙길 것 · 자세와 방법 · 지난번 고칠 점을 보여 주고, 세트를 적고, 쉬는 시간을 잰다.
   영상 분석과 상담은 클로드 채팅에서 한다. 앱에는 고칠 점의 글만 들어온다.
   기록은 모두 이 휴대폰 안에 있다(store.js). 이 파일에는 화면과 계산만 있다.
     places/이름   지도 (map.js 맨 위에 모양 설명)            moves/이름   운동 (방법, 주의점, 촬영, 그림). 기본은 data/moves.json
     plan/now     루틴 {n, note, at, week:{'1':['A','B']…}, dates:{'2030-01-07':{k:'A' 또는 null 쉼, t 까닭}}, days:{A:{n, s 짧은 이름, why, place, items:[{m, p, n, lo, hi, kg, rest, tip}]}}}
                  요일 0=일. 후보가 여럿이면 돌아가며. dates는 그날만 요일보다 먼저다
                  p는 그 운동만 하는 곳이 다를 때(집에서 먼저 하고 헬스장으로). kg를 바꾸면 다음 목표가 그 무게로 바뀌고, 그대로 두면 앱이 스스로 올린다
     logs/날짜-시각  한 번의 운동 {d, at, end, place, day, items:[{m, p, n, pk 그때 루틴의 무게, s:[{kg, r, sec, left 남은 횟수, at, cam 1 찍음 2 보냄}]}], memo}
     plan/chat    보낼 클로드 대화방 {n 이름}. 없으면 '클로드 채팅'
     feedback/이름  고칠 점 {m 운동, d 찍은 날, at 넣은 때, s: { l 기록 이름, n 세트 번호 }, t 한 줄 결론, fix: [{ t 할 일, how 이렇게, what 무슨 일이 있었나, rep 몇 회째 }] 중요한 것부터 5개까지,
                  next·nextHow 고칠 것이 없을 때 할 말, new 아직 안 봄}. 예전 분석에 있던 그림과 숫자는 읽지 않는다
     me/app       쉬는 시간, 소리 같은 설정 */
import { GymMap } from './map.js';
import { Fig } from './figure.js';
import { walk } from './route.js';
import { ahead } from './plan.js';
import * as store from './store.js';
import * as link from './link.js';
import { $, E, I, B, led, setLed, drain, flip, panel, note } from './ui.js';

const V='3.2.0';
const pad=n=>String(n).padStart(2,'0'),ymd=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const WD='일월화수목금토',num=x=>x!==''&&x!=null&&isFinite(x),nk=x=>+(+x).toFixed(2)+'',mmss=s=>Math.floor(s/60)+':'+pad(s%60),restT=s=>!s?'안 쉼':s<120?s+'초':Math.floor(s/60)+'분'+(s%60?' '+s%60+'초':'');
const ro=w=>{const c=(String(w).charCodeAt(String(w).length-1)-0xac00)%28;return w+(c&&c!==8?'으로':'로')};
const has=w=>{const c=String(w).charCodeAt(String(w).length-1);return c>=0xac00&&c<=0xd7a3&&(c-0xac00)%28>0},ya=w=>w+(has(w)?'이에요':'예요');
const dateT=d=>{const[y,m,k]=d.split('-').map(Number);return m+'월 '+k+'일('+WD[new Date(y,m-1,k).getDay()]+')'};
const PART={chest:'가슴',back:'등',sh:'어깨',arm:'팔',leg:'하체',core:'배와 허리'};
const D={places:{},moves:{},plan:{},logs:{},feedback:{},me:{}};               // 저장소에 있는 문서들
const U={place:null,on:0,sheet:null,inp:{},full:{},wl:null,old:0};                   // 화면 상태. on은 보고 있는 날(0 오늘 ~ 6)
let L=null,ready=false,base={},my=null;                                       // 지금 하는 운동, 다 읽었는지, 기본 운동, 연결 코드
const solo=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;

/* ── 저장: 한 번에 하나씩 적고, 못 적은 것은 따로 두었다가 다시 적는다 ── */
const Q=new Map();let busy=false,fails=0,retry=0;
const keep=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}},read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}};
const lay=(p,x)=>{const[c,id]=p.split('/');if(!D[c])return;if(x)D[c][id]=x;else if(c==='moves'&&base[id])D.moves[id]=base[id];else delete D[c][id]};
function save(path,data){lay(path,data);Q.set(path,data);pump()}
async function pump(){clearTimeout(retry);if(busy)return;busy=true;
 while(Q.size){const[p,d]=Q.entries().next().value;
  try{await store.put(p,d?JSON.parse(JSON.stringify(d)):null);if(Q.get(p)===d)Q.delete(p);fails=0}
  catch(e){fails++;keep('gym-q',[...Q]);retry=setTimeout(pump,Math.min(30000,1000*2**fails));break}}
 if(!Q.size&&read('gym-q'))keep('gym-q',null);busy=false;state()}
function state(){const el=$('#net');if(!el)return;const t=fails>1&&Q.size?'아직 못 적은 기록이 '+Q.size+'개 있어요. 휴대폰 저장 공간을 확인해 주세요.':'';el.textContent=t;el.hidden=!t}
async function load(){let docs={};
 try{docs=await store.all()}catch(e){fails=2;toast('저장해 둔 기록을 읽지 못했어요. 앱을 껐다 켜 주세요.')}
 try{base=await fetch('data/moves.json').then(r=>r.json())}catch(e){}
 Object.assign(D.moves,base);for(const[p,x]of Object.entries(docs))lay(p,x);for(const[p,x]of read('gym-q')||[]){lay(p,x);Q.set(p,x)}
 ready=true;pump();if(resume()&&!location.hash)go('now','');else render();sync();navigator.storage&&navigator.storage.persist&&navigator.storage.persist().catch(()=>{})}

/* ── 클로드가 넣어 준 것 받기: 앱을 열 때마다. 처음 이을 때는 25초마다 ── */
async function sync(loud){if(!ready)return;
 try{if(!my){my=await link.me();if(route()==='map'&&!P0().length||route()==='set')fresh()}const M=await link.pull();for(const m of M)for(const[p,x]of Object.entries(m.docs))lay(p,x);
  if(M.length){fresh();toast(M[M.length-1].say||'새로 들어왔어요')}else if(loud)toast('아직 새로 온 것이 없어요')}
 catch(e){if(loud)toast('지금은 확인할 수 없어요. 인터넷 연결을 봐 주세요.')}
 const w=$('#seen');if(w)w.textContent=seenT()}
const seenT=()=>link.seen.at?(link.seen.ok?'방금 확인했어요':'확인하지 못했어요. 인터넷 연결을 봐 주세요'):'';
setInterval(()=>{if(!document.hidden&&ready&&Date.now()-link.seen.at>(P0().length?15*60e3:25e3))sync()},5000);

/* ── 고칠 점: 그 운동을 가장 최근에 찍은 날의 것. 같은 날 여러 세트를 찍었으면 겹치지 않게 모은다 ── */
function tips(m){const F=Object.values(D.feedback).filter(f=>f.m===m).sort((a,b)=>String(b.d).localeCompare(String(a.d))||String(a.at||'').localeCompare(String(b.at||''))),S=F.filter(f=>f.d===F[0].d),fix=[];if(!S.length)return null;
 for(const f of S)for(const q of f.fix||[])if(!fix.some(x=>x.t===q.t))fix.push(q);return{d:S[0].d,fix:fix.slice(0,5),next:S[0].next||'이대로 한 번 더',nextHow:S[0].nextHow||'',fresh:S.some(f=>f.new)}}
/* 화면에서 본 것은 새것이 아니게 */
const read1=m=>{for(const[id,f]of Object.entries(D.feedback))if(f.m===m&&f.new){const{new:_,...x}=f;save('feedback/'+id,x)}};

/* ── 찍은 세트 ── shots는 그 가운데 보낼 것: 2주 안에 찍었고, 글을 아직 복사하지 않았고, 고칠 점도 오지 않은 것 */
const filmed=()=>sessions().flatMap(x=>x.items.flatMap(i=>i.s.map((q,n)=>({l:x.id,x,m:i.m,n,q})))).filter(s=>s.q.cam).sort((a,b)=>a.q.at-b.q.at);
const shots=()=>{const F=Object.values(D.feedback);return filmed().filter(s=>s.q.cam===1&&s.q.at>Date.now()-14*864e5&&!F.some(f=>f.m===s.m&&(f.s?f.s.l===s.l:f.d===s.x.d)))};
const hm=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())},md=d=>d.slice(5).replace('-','/').replace(/^0|(?<=\/)0/g,'');
/* 글을 붙여 넣을 곳. 방을 헷갈리지 않게 이름을 보여 준다 */
const room=()=>(D.plan.chat||{}).n||'클로드 채팅';
/* 몇 번 더 할 수 있었는지. 하나도 안 적었으면 비운다 */
const leftT=S=>S.some(q=>q.left!==undefined)?' (남은 횟수 '+S.map(q=>q.left===undefined?'?':q.left>=4?'4+':q.left).join(', ')+')':'';
/* 클로드에게 보낼 글: 어느 세트의 영상인지 알 수 있게 이름을 함께 적는다 */
function letter(S,X){const T=['근력앱에서 보내요. '+(S.length?'영상을 분석해서 분석 영상을 여기로 보내 주고, 고칠 점은 앱에 글로 넣어 주세요.':'기록을 보고 루틴이나 무게를 바꿀 것이 있으면 알려 주세요.'),'방법은 GitHub happysmin06-web/form 저장소의 CLAUDE.md에 있어요.'];
 if(S.length)T.push('','찍은 세트(영상을 이 순서로 붙였어요)',...S.map((s,k)=>{const m=D.moves[s.m]||{n:s.m,u:'kr'};return`${k+1}. ${m.n} ${s.n+1}세트 · ${setT(m,s.q)}${s.q.left===undefined?'':' · '+(s.q.left>=4?'4번 넘게':s.q.left+'번')+' 남음'} · ${md(s.x.d)} ${hm(s.q.at)} · ${s.l}/${s.m}/${s.n}`}));
 for(const x of X)T.push('',dateT(x.d)+' 기록 · '+x.id,...x.items.map(i=>{const m=D.moves[i.m]||{n:i.m,u:'kr'};return'- '+m.n+': '+setsT(m,i.s)+leftT(i.s)}),...(x.memo?['메모: '+x.memo]:[]));return T.join('\n')}
async function copy(t,ok){try{await navigator.clipboard.writeText(t);toast(ok);return true}catch(e){U.sheet={k:'text',t};sheet();return false}}

/* ── 기록 읽기 ── */
const lastAt=x=>{let t=Date.parse(x.at)||0;for(const i of x.items||[])for(const s of i.s||[])t=Math.max(t,s.at||0);return t};
const sessions=()=>Object.entries(D.logs).map(([id,x])=>({id,...x})).filter(x=>(x.items||[]).some(i=>(i.s||[]).length)).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
const hist=m=>sessions().filter(x=>!L||x.id!==L.id).map(x=>{const q=x.items.filter(i=>i.m===m),s=q.flatMap(i=>i.s||[]);return s.length?{id:x.id,d:x.d,at:lastAt(x),pk:q[0].pk,s}:null}).filter(Boolean);
const setT=(m,s)=>m.u==='s'?s.sec+'초':m.u==='r'?s.r+'회':(+s.kg?nk(s.kg)+'kg':'맨몸')+' × '+s.r;
const setsT=(m,S)=>{if(m.u!=='kr')return S.map(s=>m.u==='s'?s.sec+'초':s.r).join(', ')+(m.u==='r'?'회':'');const g=[];for(const s of S){const k=+s.kg||0,q=g[g.length-1];q&&q[0]===k?q[1].push(s.r):g.push([k,[s.r]])}return g.map(([k,r])=>(k?nk(k)+'kg':'맨몸')+' × '+r.join(', ')).join(' · ')};
const goalT=(m,g)=>g.n+'세트 × '+(g.lo?(g.lo===g.hi||!g.hi?g.lo:g.lo+'~'+g.hi)+(m.u==='s'?'초':'회'):'2회 남길 때까지')+(m.side?' (한쪽씩)':'');

/* ── 루틴: 오늘 할 날과 이번 목표 ── */
const week=()=>ahead(D.plan.now,sessions(),ymd(),L&&L.d===ymd()?L.day:null);
/* 지금 보고 있는 날(U.on). 쉬는 날이면 다음에 할 날을 미리 보인다 */
function showing(){const W=week(),j=W[U.on]?U.on:0,q=W[j]||{},n=q.k?j:W.findIndex((x,i)=>i>j&&x.k);return{W,j,q,n,dy:n<0||!W.length?null:W[n].k}}
const planItem=(m,dy)=>{const P=D.plan.now;if(!P)return null;const ds=dy?[P.days[dy]]:Object.values(P.days||{});for(const d of ds){const i=d&&d.items.find(i=>i.m===m);if(i)return i}return null};
/* 이중 진행: 모든 세트가 범위 위쪽을 채우면 가장 작은 단위로 올리고, 아니면 1회씩 더. 루틴의 무게(kg)를 바꾸면 그 무게부터 */
function goal(id,dy){const m=D.moves[id]||{},i=planItem(id,dy)||planItem(id)||{},b=m.set||{},g={n:i.n||b.n||3,lo:i.lo!==undefined?i.lo:b.lo,hi:i.hi!==undefined?i.hi:b.hi,rest:i.rest??b.rest??90,tip:i.tip||''},h=hist(id)[0],k=m.u==='s'?'sec':'r';
 const my=((D.me.app||{}).rest||{})[id];if(num(my))g.rest=my;
 const first={kg:num(i.kg)?i.kg:null,v:g.lo||m.start||null};
 if(!h||num(i.kg)&&(h.pk!==undefined&&i.kg!==h.pk||Date.parse(i.at)>h.at))return{...g,...first,why:h?'새 루틴에서 정한 무게예요.':num(i.kg)?'첫 목표예요. 너무 쉽거나 무거우면 바꿔 적어요.':m.u==='kr'?'가볍게 시작해서 '+(g.hi||12)+'회쯤 할 수 있는 무게를 찾아 적어요.':'몇 '+(m.u==='s'?'초':'회')+' 하는지 먼저 적어 봐요.'};
 const W=m.u==='kr'?Math.max(...h.s.map(s=>+s.kg||0)):0,S=m.u==='kr'?h.s.filter(s=>(+s.kg||0)===W):h.s,R=S.map(s=>+s[k]||0),lo=Math.min(...R),was='지난번 '+setsT(m,h.s);
 if(g.hi&&g.lo!==g.hi&&S.length>=g.n&&lo>=g.hi)return m.u==='kr'?{...g,kg:W+(m.inc||2.5),v:g.lo,up:1,why:'지난번에 모든 세트에서 '+g.hi+'회를 채웠어요. 무게를 올려요.'}:{...g,kg:null,v:g.hi,up:1,why:'지난번에 모든 세트를 채웠어요. 채팅에 말해 주면 다음 단계로 바꿔요.'};
 if(g.lo&&g.lo===g.hi)return{...g,kg:m.u==='kr'?W:null,v:g.lo,why:was+(m.u==='kr'&&S.length>=g.n&&lo>=g.hi?'. 쉬웠으면 '+(m.inc||1)+'kg 올려요.':'')};
 return{...g,kg:m.u==='kr'?W:null,v:Math.max(g.lo||1,g.hi?Math.min(g.hi,lo+(m.u==='s'?5:1)):lo+1),why:was+'. '+(m.u==='s'?'5초씩 더 버텨요.':'세트마다 1회씩 더 해 봐요.')}}
const where=id=>Object.entries(D.places).sort((a,b)=>(a[1].o||0)-(b[1].o||0)).flatMap(([p,P])=>(P.items||[]).filter(i=>(i.mv||[]).includes(id)).map(i=>({p,P,i})));

/* ── 하는 자리와 걸어갈 길 ── 지도에 적힌 자리(go)가 있으면 거기, 없으면 기구의 가운데(raw) */
const stand=(P,m)=>{const g=(P.go||{})[m];if(g&&num(g.x))return{...g,to:g.to||[g.x,g.y]};const i=(P.items||[]).find(i=>(i.mv||[]).includes(m));return i||g?{...g,raw:1,...(i?{to:[i.x,i.y]}:{})}:null};
const trails=new WeakMap();function trail(P,S){let m=trails.get(P);if(!m)trails.set(P,m={});const k=S.join('|');return k in m?m[k]:m[k]=walk(P,S)}
/* 챙길 것의 빈칸: {kg} 그날의 무게, {판} 바에 끼울 원판. | 뒤쪽은 무게가 0일 때의 글 */
const fill=(t,m,g,bar=20)=>{const[a,b]=t.split('|'),k=num(g.kg)?+g.kg:null;return b&&k===0?b:a.replace('{kg}',k?nk(k)+'kg':nk(m.start||5)+'kg쯤').replace('{판}',k===null?'빈 바부터 가볍게 찾아요.':k<=bar?'원판 없이 빈 바로 해요.':'원판을 한쪽에 '+nk((k-bar)/2)+'kg씩 끼워요.')};

/* ── 지금 하는 운동 ── */
const cur=()=>L&&L.items[L.i],done=i=>i.s.length>=i.n,setsN=x=>x.items.reduce((a,i)=>a+i.s.length,0);
const spot=(m,dy,pl)=>{const Y=D.plan.now&&D.plan.now.days[dy],i=Y&&Y.items.find(i=>i.m===m);return i?i.p||Y.place:pl},item=(m,dy,pl)=>({m,n:goal(m,dy).n,p:spot(m,dy,pl),pk:(planItem(m,dy)||planItem(m)||{}).kg??null,s:[]});
function begin(place,dy,ids,first=ids[0],seen){const t=new Date();if(!L)L={id:ymd(t).replace(/-/g,'')+'-'+pad(t.getHours())+pad(t.getMinutes())+pad(t.getSeconds()),d:ymd(t),at:t.toISOString(),end:null,place,day:null,items:[],i:0,rest:null,memo:''};
 if(dy)L.day=dy;for(const m of ids)if(!L.items.some(i=>i.m===m))L.items.push(item(m,dy,place));
 L.i=L.items.findIndex(i=>i.m===first);if(seen)cur().go=1;if(cur().p)L.place=cur().p;U.on=0;U.place=null;put();wake(true);sound();go('now','up')}
/* 오늘 루틴으로 시작: 오늘 이미 한 것은 빼고, 고른 운동(m)이나 첫 운동부터 */
function beginDay(dy,m){const Y=D.plan.now.days[dy],u=Y.items.filter(i=>D.moves[i.m]&&(!didToday(i)||i.m===m)),l=(u.length?u:Y.items).map(i=>i.m);begin(Y.place,dy,l,m||l[0],route()==='x')}
function put(){if(!L){keep('gym-live',null);return}keep('gym-live',L);if(setsN(L)||D.logs[L.id]){const{id,i,ask,...d}=L;save('logs/'+id,JSON.parse(JSON.stringify({...d,items:d.items.filter(x=>x.s.length).map(({go,...x})=>x)})))}}
/* 앱이 꺼졌다 켜졌을 때: 3시간 안에 하던 운동이면 이어서 */
function resume(){if(L||U.old)return 0;U.old=1;const x=read('gym-live');if(x&&x.items&&!x.end&&Date.now()-Math.max(lastAt(x),Date.parse(x.at))<108e5){L=x;return 1}
 const s=sessions()[0];if(s&&!s.end&&Date.now()-lastAt(s)<108e5){L={i:s.items.length-1,...JSON.parse(JSON.stringify(s))};const P=D.plan.now,d=P&&L.day&&P.days[L.day];if(d){for(const i of d.items)if(!L.items.some(x=>x.m===i.m))L.items.push(item(i.m,L.day,d.place))}return 1}return 0}
function inp(){const i=cur(),m=D.moves[i.m];if(!U.inp[i.m]){const g=goal(i.m,L.day),s=i.s[i.s.length-1];U.inp[i.m]=s?{kg:s.kg??'',v:(m.u==='s'?s.sec:s.r)??''}:{kg:g.kg??m.start??'',v:g.v??m.start??''}}return U.inp[i.m]}
function log(){const i=cur(),m=D.moves[i.m],x=inp(),v=+x.v,kg=+x.kg||0;sound();
 if(!(v>0)){toast(m.u==='s'?'버틴 시간을 넣어 주세요':'횟수를 넣어 주세요');return}if(m.u==='kr'&&!num(x.kg)&&m.start){toast('무게를 넣어 주세요');return}if(v>(m.u==='s'?1200:200)||kg>400||v%1){toast('숫자를 한 번 확인해 주세요');return}
 i.s.push({...(m.u==='kr'?{kg,r:v}:m.u==='s'?{sec:v}:{r:v}),at:Date.now()});L.ask=[L.i,i.s.length-1];U.again=0;delete U.full[i.m];const g=goal(i.m,L.day);
 const all=L.items.every(done);L.rest=!all&&g.rest?{end:Date.now()+g.rest*1000,dur:g.rest}:null;U.rang=0;
 if(i.s.length===i.n&&!all){const n=L.items.findIndex((q,k)=>k>L.i&&!done(q));L.i=n>=0?n:L.items.findIndex(q=>!done(q));const to=cur().p;
  if(to&&to!==i.p){L.rest=null;L.place=to;U.place=null}}
 put();wake(true);flip(()=>render(1),'fade')}
const left=()=>L&&L.rest?Math.ceil((L.rest.end-Date.now())/1000):null;
/* 쉬는 시계. 숫자가 바뀌는 때에 꼭 맞춰 깨어난다: 0.25초마다 들여다보면 숫자가 넘어가는 사이가 들쭉날쭉해진다 */
let tk=0;const ledT=s=>s>0?mmss(s):'+'+mmss(-s),miniT=s=>s==null?'운동 중':s>0?'쉬는 중 '+mmss(s):'쉬는 시간 끝';
const clock=(s,slim)=>`<div class="led${s<=0?' over':''}${slim?' slim':''}"><p>${s>0?'쉬는 중':slim?'다 쉬었어요':'다음 세트 할 차례예요'}</p><div id="led" data-t="${ledT(s)}">${led(ledT(s))}</div><div class="ledl"><i id="ledb"></i></div><div class="ledk">${s>0?B('more','30초 더'):''}${B('skip',s>0?slim?'그만':'그만 쉬기':'확인')}</div></div>`;
function tick(){clearTimeout(tk);if(!L||!L.rest)return;const ms=L.rest.end-Date.now(),s=Math.ceil(ms/1000),el=$('#led'),m=$('#mini b');
 if(s<=0&&!U.rang){U.rang=1;if(s>-3)beep();const c=$('.led');if(c)c.outerHTML=clock(s,c.classList.contains('slim'))}else if(el)setLed(el,ledT(s));
 if(m&&m.textContent!==miniT(s))m.textContent=miniT(s);tk=setTimeout(tick,ms-(s-1)*1000+5)}
/* 끝나는 소리: 음악을 끊지 않고, 무음 스위치를 켜 두면 울리지 않는다 */
let AC=null;function sound(){if((D.me.app||{}).mute)return;try{if(!AC){if(navigator.audioSession)navigator.audioSession.type='ambient';AC=new(window.AudioContext||window.webkitAudioContext)()}AC.resume()}catch(e){}}
function beep(){if(!AC||(D.me.app||{}).mute)return;try{const t=AC.currentTime;[0,.2,.4].forEach((d,k)=>{const o=AC.createOscillator(),g=AC.createGain();o.frequency.value=k<2?880:1320;g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(.25,t+d+.02);g.gain.exponentialRampToValueAtTime(.0001,t+d+(k<2?.13:.4));o.connect(g).connect(AC.destination);o.start(t+d);o.stop(t+d+.45)})}catch(e){}}
let WL=null;async function wake(on){try{if(!on){WL&&WL.release();WL=null;return}if(WL||document.hidden)return;if(!navigator.wakeLock)throw 0;WL=await navigator.wakeLock.request('screen');WL.addEventListener('release',()=>{WL=null});U.wl=1}catch(e){if(U.wl!==0){U.wl=0;if(shown==='#now')render()}}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(L)wake(true);pump();if(route()==='now')render();else tick();if(Date.now()-link.seen.at>15e3)sync()}});

/* ── 화면 ── */
/* 적은 숫자만큼 넓게(숫자 .6em, 점 .27em). 단위까지 길면 조금 작게 */
const fit=(v,u)=>{v=String(v);return'width:'+Math.max(.9,[...v].reduce((a,c)=>a+(c==='.'?.27:.6),.08)).toFixed(2)+'em'+((v+u).length>6?';font-size:24px':'')},refit=el=>{el.style.cssText=fit(el.value,el.nextElementSibling.textContent)};
const route=()=>{const h=location.hash.slice(1);return/^(log|set)$/.test(h)||h==='now'&&L?h:h.startsWith('x-')&&D.moves[h.slice(2)]?'x':'map'};
/* 화면 옮기기. 안으로 들어가거나 올라올 때만 지나온 길에 남긴다: 뒤로 밀어도 같은 화면이 두 번 나오지 않게 */
let way='';const go=(h,how='in')=>{U.sheet=null;if(location.hash.slice(1)===h)return render(1);if(how==='in'||how==='up'){way=how;location.hash=h}else{history.replaceState(null,'','#'+h);flip(render,how)}};
const pos={};let shown=null;
/* 저장소에서 새로 온 것: 입력하는 중이면 다 쓸 때까지 기다린다 */
let wait=false;function fresh(){const a=document.activeElement;if(a&&/INPUT|TEXTAREA/.test(a.tagName)){wait=true;return}render()}
document.addEventListener('focusout',()=>setTimeout(()=>{if(wait){wait=false;fresh()}},60));
function render(top){const r=route(),v=$('#view'),key=r==='map'?r:location.hash;if(shown!==null&&v.children.length)pos[shown]=scrollY;Fig.stop();TR=null;v.className='v-'+r;v.innerHTML=ready?{map:vMap,x:vMove,now:vNow,log:vLog,set:vSet}[r]():'';
 scrollTo(0,top===1&&key===shown||key!==shown&&!/^(map|log)$/.test(r)||top===1&&r==='now'?0:pos[key]||0);shown=key;
 const f=v.querySelector('[data-fig]');if(f)Fig.play(f,D.moves[f.dataset.fig].fig,f.dataset.fig);stroll(v);if(r==='x')read1(key.slice(3));else if(r==='now'&&!cur().s.length)read1(cur().m);
 $('#tabs').innerHTML=[['map','map','운동'],['log','log','기록']].map(([h,i,t])=>{const on=h===(r==='log'||r==='set'?'log':'map');return`<button type="button" data-a="tab:${h}" class="${on?'on':''}"${on?' aria-current="page"':''}>${I(i)}${t}</button>`}).join('');
 const m=$('#mini');m.hidden=!L||r==='now';if(L&&r!=='now'){const i=cur();m.innerHTML=`<span><b>${miniT(left())}</b><small>${E((D.moves[i.m]||{}).n)} ${i.s.length}/${i.n}세트</small></span>${I('go')}`}
 const it=v.querySelector('.its .on');if(it)it.parentNode.scrollLeft=it.offsetLeft-it.parentNode.offsetLeft-28;$('#tabs').hidden=r==='now';document.body.className=(r==='now'?'':'tabs')+(m.hidden?'':' mini')+(r==='now'?' work':r==='x'?' over':'');
 if(L&&L.rest)drain($('#ledb'),L.rest.end-Date.now(),L.rest.dur*1000);tick();sheet();state()}

const P0=()=>Object.entries(D.places).sort((a,b)=>(a[1].o||0)-(b[1].o||0));
/* 걸어갈 길을 따라가는 점. 화면 합성(transform)만으로 움직이고, 화면을 다시 그려도 가던 데서 이어 간다. 번호표(hide)는 가리지 않게 밑으로 지나간다 */
let TR=null,TW=null;
function stroll(v){const b=v.querySelector('[data-walk]'),i=b&&b.querySelector('.me0');if(!i||!TR||!i.animate||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const{pts,at,vb,key,loop,hide=[]}=TR,k=b.clientWidth/vb[2],N=[];let t=0,len=0,s=1,o=pts[0];const under=p=>hide.some(([x,y,a,b])=>Math.abs(p[0]-x)<a&&Math.abs(p[1]-y)<b),put=p=>N.push([t,`translate(${((p[0]-vb[0])*k).toFixed(1)}px,${((p[1]-vb[1])*k).toFixed(1)}px)`,under(p)]),v0=vb[2]<700?170:300;put(o);
 for(const p of pts.slice(1)){const d=Math.hypot(p[0]-o[0],p[1]-o[1]);len+=d;t+=d/v0;o=p;const stop=s<at.length&&len>=at[s]-.5;if(stop||t-N[N.length-1][0]>.05)put(p);if(stop){t+=.7;put(p);s++}}
 const now=performance.now();TW=TW&&TW.key===key&&now-TW.seen<1500?TW:{key,from:now+500};const run=()=>{TW.seen=performance.now()};run();
 const a=i.animate(N.map(([x,tr,u])=>({offset:x/t,transform:tr,opacity:u||x<.15||x>t-.15?0:1})),{duration:t*1000,iterations:loop});a.currentTime=now-TW.from;a.onfinish=run;for(const ms of[4e3,8e3,16e3])setTimeout(()=>i.isConnected&&run(),ms)}
/* 그날의 순서를 지도에: 번호와 걸어갈 길 */
function plot(P,pl,Y,now){const Q=Y?Y.items.map((i,k)=>({m:i.m,k:k+1,ok:now&&didToday(i),at:i.p||Y.place})).filter(q=>q.at===pl&&D.moves[q.m]):[],N=[],S=[];
 for(const q of Q){const g=stand(P,q.m);if(!g||!g.to)continue;const[x,y]=g.to,n=N.find(n=>Math.hypot(n.x-x,n.y-y)<60);if(n){n.t+='·'+q.k;n.m.push(q.m);n.ok=n.ok&&q.ok}else N.push({x,y,t:q.k+'',m:[q.m],ok:q.ok});if(!g.raw)S.push(g.to)}
 return{use:(P.items||[]).filter(i=>Q.some(q=>(i.mv||[]).includes(q.m))).map(i=>i.id),pins:N.map(n=>({...n,a:'pin:'+n.m,n:n.t+'번 '+n.m.map(m=>D.moves[m].n).join(', ')})),R:P.door&&S.length?trail(P,[[P.door.x,P.door.y],...S]):null}}
/* 그날 쓰는 자리와 기구가 다 들어오는 만큼만 크게 본다. 가로세로 비는 처음 보기(view)와 같다 */
function near(P,T){const v=P.view,k=v[2]/v[3];if(!T.pins.length)return v;const X=[],Y=[],add=(x,y,a,b)=>{X.push(x-a,x+a);Y.push(y-b,y+b)};for(const n of T.pins)add(n.x,n.y,60,70);
 for(const i of P.items)if(T.use.includes(i.id)&&!/^(bar|ymat)$/.test(i.k)){const r=Math.abs(i.r||0)===90;add(i.x,i.y,(r?i.h:i.w)/2+14,(r?i.w:i.h)/2)}
 const x0=Math.min(...X),x1=Math.max(...X),y0=Math.min(...Y),y1=Math.max(...Y),w=Math.min(v[2],Math.max(620,x1-x0,(y1-y0)*k));return[inside((x0+x1-w)/2,w,P.w),inside((y0+y1-w/k)/2,w/k,P.h),Math.round(w),Math.round(w/k)]}
function vMap(){const P=P0();if(!P.length)return vLink();
 const R=D.plan.now,S=showing(),{W,j,q}=S,Y=R&&S.dy?R.days[S.dy]:null,pl=D.places[U.place]?U.place:!j&&L&&D.places[L.place]?L.place:Y&&D.places[Y.place]?Y.place:P[0][0],M=D.places[pl];
 const z=M.view&&!U.whole,T=plot(M,pl,Y,!j&&S.n===0),vb=z?near(M,T):[-16,-16,M.w+32,M.h+32],tag=[];let cap=E(M.note||'');
 if(T.R){const R=T.R,u=11.5*vb[2]/(Math.min(innerWidth,720)-24),e=Math.max(0,R.pts.findIndex(p=>p[1]<vb[1]+vb[3]-u*.4)),p=R.pts[e],gone=R.pts.slice(0,e+1).reduce((a,p,i,A)=>i?a+Math.hypot(p[0]-A[i-1][0],p[1]-A[i-1][1]):0,0);
  tag.push({x:p[0]+u*(z?2.9:2.2),y:p[1]+(z?-u*.3:u*.4),t:z?'입구 쪽':M.door.n});TR={pts:R.pts.slice(e),at:[0,...R.at.map(x=>x-gone).filter(x=>x>1)],vb,key:S.dy+pl+z,loop:2,hide:T.pins.map(n=>{const w=n.t.length||1,f=z?u:u*10/11.5;return[n.x,n.y,f*(w>1?.31*w+1.3:1.4),f*1.4]})};cap=(S.n>j?dayN(W[S.n],S.n)+' 걸을 길이에요. ':'')+'번호 순서대로 가요. '+cap}
 const name=!R||!W.length?'우리 '+M.n:(j?WD[q.w]+'요일은 ':'오늘은 ')+(q.k?R.days[q.k].n:'쉬는 날');
 let h=`<div class="top"><div class="hd"><div>${W.length?`<small>${+q.d.slice(5,7)}월 ${+q.d.slice(8)}일 ${WD[q.w]}요일</small>`:''}<h1>${E(name)}</h1></div><div class="seg" role="tablist">${P.map(([id,p])=>B('place:'+id,E(p.n),id===pl?'on':'','role="tab" aria-selected="'+(id===pl)+'"')).join('')}</div></div><div class="mapbox" data-map="${E(pl)}"${T.R?' data-walk':''}>${GymMap.svg(M,{pins:T.pins,use:T.use,path:T.R&&T.R.d,tags:tag,view:z?vb:null,px:Math.min(innerWidth,720)-24})}${T.R?'<i class="me0"></i>':''}</div><p class="cap"><span>${cap}</span>${M.view?B('whole',z?'전체 보기':'크게 보기'):''}</p></div>`;
 h+='<div class="body">'+news()+today(R,Y,S);
 const by={};for(const i of M.items||[])for(const m of i.mv||[])if(D.moves[m])(by[D.moves[m].part]=by[D.moves[m].part]||new Set()).add(m);
 h+=`<h2>${E(M.n)}에서 할 수 있는 운동</h2>`+Object.keys(PART).filter(p=>by[p]).map(p=>`<div class="pt"><b>${PART[p]}</b><div>${[...by[p]].sort((a,b)=>D.moves[a].o-D.moves[b].o).map(m=>B('move:'+m,E(D.moves[m].n),'chip')).join('')}</div></div>`).join('');
 const no=(M.items||[]).filter(i=>i.ask);if(no.length)h+=`<h2>이름을 확인할 기구</h2><p class="sub">다음에 찍을 때 이름표도 함께 찍어 주면 방법을 넣어 드려요.</p><ul class="ask">${no.map(i=>`<li><b>${E(i.n)}</b> ${E(i.ask)}</li>`).join('')}</ul>`;
 return h+'</div>'}
const dayN=(q,i)=>i===1?'내일':WD[q.w]+'요일에';
const didToday=i=>{const t=ymd();return sessions().filter(x=>x.d===t).flatMap(x=>x.items).filter(q=>q.m===i.m).reduce((a,q)=>a+q.s.length,0)>=i.n};
function today(R,Y,S){const{W,j,q,n,dy}=S;if(!R||!W.length)return'<section class="day"><h2>오늘 루틴</h2><p class="sub">루틴은 채팅에서 정하고 있어요. 그동안은 지도에서 기구를 눌러 바로 적을 수 있어요.</p></section>';
 const today1=W[0].k&&R.days[W[0].k].items.every(didToday),now=!j&&n===0,wk=`<div class="wk">${W.map((x,i)=>B('on:'+i,`<span>${i?WD[x.w]:'오늘'}</span><b>${!i&&today1?I('ok'):x.k?E(R.days[x.k].s||x.k):'쉼'}</b>`,(i===j?'on':'')+(x.k?'':' no')+(!i&&today1?' ok':''),`aria-pressed="${i===j}" aria-label="${+x.d.slice(5,7)}월 ${+x.d.slice(8)}일 ${WD[x.w]}요일, ${x.k?E(R.days[x.k].n):'쉬는 날'}${!i&&today1?', 다 했음':''}"`)).join('')}</div>`;
 let h=`<section class="day">${wk}`;if(!q.k)h+=`<p class="lead">${E(q.t||'근력운동을 쉬는 날이에요.')}</p>`;else if(q.t)h+=`<p class="lead">${E(q.t)}</p>`;if(!Y)return h+'</section>';
 const all=now&&Y.items.every(didToday),st=now&&L&&L.day===dy,sum=Y.items.reduce((a,i)=>a+i.n,0),mn=Math.round(Y.items.reduce((a,i)=>a+i.n*(goal(i.m,dy).rest+45)+60,0)/300)*5,at=i=>i.p||Y.place,pn=p=>E((D.places[p]||{}).n||p),go2=[...new Set(Y.items.map(at))],many=go2.length>1;let was='';
 if(n>j)h+=`<h2>${n===1?'내일은 ':WD[W[n].w]+'요일은 '}${E(Y.n)}</h2>`;
 h+=`<p class="sub">${many?pn(go2[0])+'에서 먼저 하고 '+ro(pn(go2[1]))+' 가요. ':''}${Y.items.length}가지, ${sum}세트, 약 ${mn}분${Y.why?'. '+E(Y.why):''}</p>${all?`<p class="good">${I('ok')}오늘 할 운동을 다 했어요.</p>`:now?B('begin:'+dy,I('play')+(st?'이어서 하기':'운동 시작'),'btn'):''}
 <ol class="plan">${Y.items.map((i,k)=>{const m=D.moves[i.m];if(!m)return'';const g=goal(i.m,dy),f=now&&didToday(i),T=tips(i.m),hd=many&&at(i)!==was?`<li class="stop">${B('place:'+at(i),I(at(i)==='home'?'home':'map')+pn(at(i)))}</li>`:'';was=at(i);return hd+`<li class="${f?'ok':''}"><button type="button" data-a="move:${E(i.m)}"><i>${f?I('ok'):k+1}</i><span><b>${E(m.n)}</b><small>${goalT(m,g)}${m.u==='kr'?', '+(g.kg==null?'무게 찾기':+g.kg?nk(g.kg)+'kg'+(m.each?'씩':''):'맨몸'):''}${T&&T.fix.length?`<u>고칠 점 ${T.fix.length}</u>`:''}</small></span>${g.up?'<em>올리기</em>':''}${I('go')}</button></li>`}).join('')}</ol>${now?'':B('begin:'+dy,'이 운동을 오늘 하기','ghost')}${R.note?`<details class="note"><summary>${E(R.n)} 루틴의 규칙</summary><p>${E(R.note)}</p></details>`:''}</section>`;return h}

/* 처음 켰을 때: 클로드와 잇기 */
const vLink=()=>`<div class="top"><div class="hd"><h1>근력앱</h1></div></div><div class="body"><h1>클로드와 이어 주세요</h1><p class="sub">한 번만 하면 돼요. 이으면 우리 헬스장 지도와 루틴이 들어와요. 영상에서 찾은 고칠 점도 글로 와요.</p><ol class="how join"><li>아래 단추로 연결 코드를 복사해요.</li><li>근력앱을 이어서 만드는 클로드 채팅에 붙여 넣어 보내요.</li><li>클로드가 넣었다고 하면 여기서 기다려요. 1~2분 안에 저절로 바뀌어요.</li></ol>${B('code','연결 코드 복사','btn',my?'':'disabled')}<p class="code">${my?E(my.code):'코드를 만드는 중이에요'}</p>${B('pull','지금 확인','ghost')}<p class="sub mid" id="seen">${seenT()}</p><p class="sub">연결 코드는 남이 봐도 괜찮아요. 넣어 주는 내용은 이 휴대폰에서만 열려요.</p></div>`;
/* 새로 온 고칠 점 */
const news=()=>{const M=[...new Set(Object.values(D.feedback).filter(f=>f.new&&D.moves[f.m]).map(f=>f.m))];return M.length?`<div class="pick news">${M.slice(0,4).map(m=>{const n=tips(m).fix.length;return`<button type="button" data-a="move:${E(m)}"><i>${n||I('ok')}</i><span><b>${n?'새 고칠 점 '+n+'가지':'고칠 점이 없었어요'}</b><small>${E(D.moves[m].n)}</small></span>${I('go')}</button>`}).join('')}</div>`:''};
/* 고칠 점 카드. 운동 중에는(k = 적은 세트 수) 할 일만 보이고, 누르면 방법까지 펼친다. 두 가지까지는 첫 세트 전에 펼쳐 둔다 */
const wide=(T,m,k)=>U.full[m]??(!k&&T.fix.length<3);
function fixT(m,k){const T=tips(m);if(!T)return'';const now=k!==undefined,o=!now||wide(T,m,k);const d=+T.d.slice(5,7)+'월 '+ +T.d.slice(8)+'일 영상';if(!T.fix.length)return k?'':`<section class="fix none1"><h2>지난번엔 고칠 점이 없었어요<small>${d}</small></h2><p>${E(T.next)}${T.nextHow?'. '+E(T.nextHow):''}</p></section>`;
 return`<section class="fix${o?'':' short'}${T.fix.length>1?' many':''}"${now?` data-a="full:${E(m)}" role="button" tabindex="0" aria-expanded="${o}"`:''}><h2>지난번 고칠 점<small>${now?(o?'접기':'누르면 방법이 나와요'):d}</small></h2><ol>${T.fix.map(q=>`<li><b>${E(q.t)}</b>${!o?'':`<p>${E(q.how)}</p>${q.what?`<p class="why">${q.rep?E(q.rep)+' · ':''}${E(q.what)}</p>`:''}`}</li>`).join('')}</ol></section>`}
/* ── 한 운동을 이루는 조각 ── 운동 화면과 운동 중의 안내가 함께 쓴다 */
/* 몇 세트, 몇 회, 몇 kg, 몇 초 쉬기 */
function cells(m,g){const u=m.u==='s'?'초':'회',C=[['세트',g.n,''],[m.u==='s'?'시간':'횟수',...(g.lo?[(g.lo===g.hi||!g.hi?g.lo:g.lo+'~'+g.hi),u+(m.side?'씩':'')]:['2회 남기기',''])]];
 if(m.u==='kr')C.push(['무게',...(g.kg==null?['찾기','']:+g.kg?[nk(g.kg),'kg'+(m.each?'씩':'')]:['맨몸',''])]);C.push(['쉬기',...(!g.rest?['안 쉼','']:g.rest%60||g.rest<60?[g.rest,'초']:[g.rest/60,'분'])]);
 return`<div class="cells">${C.map(([l,v,u])=>`<div><small>${l}</small><b${String(v).length>4?' class="s"':''}>${v}${u?`<i>${u}</i>`:''}</b></div>`).join('')}</div><p class="sub">${m.side?'한쪽을 다 하고 바꿔요. ':''}${E(g.why)}${g.tip?' '+E(g.tip):''}</p>`}
/* 하는 자리: 앞 자리(from)에서 걸어갈 길, 챙길 것, 보는 쪽. from이 없으면 자리만 */
function goT(id,m,P,g,from,was){const s=P&&stand(P,id);if(!s||!s.n)return'';const T=(s.t||[]).map(([a,b])=>`<div><dt>${E(a)}</dt><dd>${E(fill(b,m,g,P.bar))}</dd></div>`).join(''),k=s.take&&(P.stops||{})[s.take];let pic='',far='',same=was&&was===s.n;
 if(!s.raw){const S=from?[from,...(k?[[k.x,k.y]]:[]),s.to]:null,R=S&&trail(P,S);same=!!from&&!R;
  if(!same){const A=R?[...R.pts,[s.x,s.y]]:[[s.x,s.y],...(k?[[k.x,k.y]]:[])],X=A.map(p=>p[0]),Z=A.map(p=>p[1]),x0=Math.min(...X)-90,x1=Math.max(...X)+90,pad=Math.max(80,(Math.max(...Z)-Math.min(...Z))*.12),y0=Math.min(...Z)-pad,y1=Math.max(...Z)+pad;let w=Math.max(x1-x0,430),h=Math.max(y1-y0,w/1.65);w=Math.max(w,h*1.12);
   const vb=[inside((x0+x1-w)/2,w,P.w),inside((y0+y1-h)/2,h,P.h),Math.round(w),Math.round(h)],lit=(P.items||[]).filter(i=>(i.mv||[]).includes(id)||k&&k.i===i.id).map(i=>i.id),tag=R&&from===door(P)?[{x:from[0]+w*.075,y:from[1]+w*.055,t:P.door.n}]:[];
   if(R){TR={...R,vb,key:id,loop:5};far=R.len<150?'바로 옆':'약 '+Math.round(R.len/100)+'m'}
   pic=`<div class="mapbox"${R?' data-walk':''}>${GymMap.svg(P,{crop:vb,lit,path:R&&R.d,me:{x:s.x,y:s.y,f:s.f,lie:s.lie},tags:tag,px:Math.min(innerWidth,720)-32})}${R?'<i class="me0"></i>':''}</div>`}}
 return`<section class="spot"><h2>${from===undefined?E(s.n):same?'같은 자리에서 해요':E(ro(s.n))+' 가요'}${far||from===undefined?`<small${far?'':' class="q"'}>${far||'하는 자리'}</small>`:''}</h2>${pic}${T?`<dl>${T}</dl>`:''}</section>`}
const door=P=>{if(!P.door)return undefined;const m=trails.get(P)||trails.set(P,{}).get(P);return m.door||(m.door=[P.door.x,P.door.y])};
/* 자세와 방법: 멈춘 자세에 짚은 번호가 방법의 번호와 같다 */
const wayT=(id,m,live)=>`<h2>자세와 방법</h2><div class="pose">${live?`<div class="scene sm" data-fig="${E(id)}">${Fig.svg(m.fig,0,2)}</div>`:''}${Fig.strip(m,Math.min(innerWidth,720)-32)}</div><ol class="how">${(m.how||[]).map(x=>`<li>${E(x)}</li>`).join('')}</ol>${m.feel?`<p class="feel">${E(m.feel)}</p>`:''}<h2>주의할 점</h2><ul class="care">${(m.care||[]).map(x=>`<li>${E(x)}</li>`).join('')}</ul>`;
function vMove(){const id=location.hash.slice(3),m=D.moves[id];if(!m)return'<div class="body"><p class="sub">불러오는 중이에요</p></div>';const W=where(id),w=W.find(x=>x.p===U.place)||W[0],g=goal(id),h=hist(id),off=w&&w.i.off,on=L&&L.items.some(i=>i.m===id);
 let s=`<div class="scene" data-fig="${E(id)}">${Fig.svg(m.fig,0,1.45)}${B('back',I('back'),'rb','aria-label="뒤로"')}</div><div class="body"><h1 class="mv">${E(m.n)}</h1><p class="sub">${E(m.mu)}${w?'. '+E(w.P.n)+' '+E(w.i.n):''}</p>`;
 if(off)s+=`<p class="warn"><b>지금은 못 쓸 수 있어요</b>${E(off)}</p>`;if(m.warn)s+=`<p class="warn"><b>꼭 지켜요</b>${E(m.warn)}</p>`;
 s+=cells(m,g)+fixT(id)+(w?goT(id,m,w.P,g):'')+wayT(id,m);
 s+=`<h2>촬영 자리</h2>${camT(id,m,w)}`;
 if(h.length)s+=`<h2>지난 기록</h2><ul class="old">${h.slice(0,8).map(x=>`<li><span>${dateT(x.d)}</span><b>${setsT(m,x.s)}</b></li>`).join('')}</ul>`;
 return s+`</div><div class="foot">${B((on?'cur:':'start:')+id,I('play')+(on?'이어서 적기':L?'지금 운동에 더하기':'세트 시작'),'btn')}</div>`}
const inside=(v,s,max)=>Math.round(Math.max(-14,Math.min(max+14-s,v)));
function camT(id,m,w){const c=m.cam||{},q=w&&w.P.cams&&w.P.cams[id];let pic;if(q){const x=(q.x+q.tx)/2,y=(q.y+q.ty)/2,W=Math.max(380,Math.abs(q.x-q.tx)+260,(Math.abs(q.y-q.ty)+240)*1.35);pic=GymMap.svg(w.P,{cam:id,crop:[inside(x-W/2,W,w.P.w),inside(y-W/2.7,W/1.35,w.P.h),Math.round(W),Math.round(W/1.35)]})}else pic=GymMap.plain(c);
 const d=q&&q.d||c.d,hh=q&&q.h||c.h,ld=q?q.land:c.land;
 return`<div class="cambox">${pic}</div><dl class="cam"><div><dt>방향</dt><dd>${E(q&&q.t||c.t)}</dd></div><div><dt>거리</dt><dd>${(d?nk(d):3)+'m'}</dd></div><div><dt>높이</dt><dd>${E(hh)}</dd></div><div><dt>휴대폰</dt><dd>${ld?'가로로':'세로로'}</dd></div></dl>${q&&q.put?`<ul class="put"><li><b>휴대폰</b>${E(q.put)}${q.on==='삼각대'?' (삼각대)':''}</li><li><b>나</b>${E(q.me)}</li></ul>`:w?`<p class="sub">이 운동은 자리를 아직 재지 않아서 방향과 거리만 알려 드려요.</p>`:''}<ul class="care"><li>${E(c.see)}${/까지$/.test(c.see)?'':'까지'} 화면에 다 나오게 해요.</li><li>휴대폰은 세워 두고, 1배 렌즈로 1080p 60fps로 찍어요.</li><li>시작 전과 끝난 뒤에 2초씩 가만히 있고, 자르지 않은 원본을 채팅에 보내요.</li></ul><p class="sub">${c.an?'각도와 속도까지 재는 종목이에요.':'이 종목은 아직 재지 못해서 눈으로 보고 알려 드려요.'}</p>`}

function vNow(){const i=cur(),m=D.moves[i.m];if(!m)return`<div class="bar">${B('fold',I('down'),'rb','aria-label="접기"')}<b>불러오는 중이에요</b></div>`;const x=inp(),g=goal(i.m,L.day),s=left(),k=i.s.length,all=L.items.every(done),mins=Math.floor((Date.now()-Date.parse(L.at))/60000),mute=(D.me.app||{}).mute,lead=!k&&!i.go&&!all;
 let h=`<div class="bar">${B('fold',I('down'),'rb','aria-label="접기"')}<b>${mins<1?'방금 시작':mins+'분째'}</b>${B('mute',I(mute?'mute':'bell'),'rb','aria-label="끝나는 소리 '+(mute?'켜기':'끄기')+'"')}${B('end','끝내기','end')}</div>`;
 if(L.items.length>1)h+=`<div class="its">${L.items.map((q,n)=>B('it:'+n,`${done(q)?I('ok'):''}${E((D.moves[q.m]||{}).n)} <small>${q.s.length}/${q.n}</small>`,(n===L.i?'on':'')+(done(q)?' ok':''))).join('')}</div>`;
 if(s!=null)h+=clock(s,lead);
 else if(!all&&!lead)h+=`<div class="scene sm" data-fig="${E(i.m)}">${Fig.svg(m.fig,0,2.1)}</div>`;
 const a=L.ask&&L.items[L.ask[0]]&&L.items[L.ask[0]].s[L.ask[1]];if(a&&a.left===undefined&&D.moves[L.items[L.ask[0]].m].u!=='s')h+=`<div class="ask1"><p>방금 세트, 몇 번 더 할 수 있었어요?</p><div>${[['0','못 해요'],['1','1번'],['2','2번'],['3','3번'],['4','4번 넘게']].map(([v,t])=>B('left:'+v,t)).join('')}</div></div>`;
 if(all)h+=`<div class="fin"><h1>다 했어요!</h1><p class="sub">${L.items.length}가지, ${setsN(L)}세트를 적었어요.</p></div>`;
 if(lead)return h+guide(i,m,g);
 h+=`<div class="body"><div class="now"><h1 class="mv">${E(m.n)}</h1>${B('move:'+i.m,'방법','lnk')}${B('cam:'+i.m,I('cam')+'촬영','lnk cam')}</div>`;
 if(m.warn)h+=`<p class="warn">${E(m.warn)}</p>`;h+=fixT(i.m,k);
 const st=(key,v,u,l)=>`<div class="stp">${B('step:'+key+':-1','<span>−</span>','',`aria-label="${l} 줄이기"`)}<label><input id="in-${key}" data-in="${key}" inputmode="decimal" type="text" value="${E(v)}" style="${fit(v,u)}" placeholder="0" autocomplete="off" aria-label="${l}"><span>${u}</span></label>${B('step:'+key+':1','<span>+</span>','',`aria-label="${l} 늘리기"`)}</div>`;
 const rest=`<div class="rest"><span>쉬는 시간</span>${[0,60,90,120,180].map(r=>B('rest:'+r,r?restT(r):'끔',g.rest===r?'on':'')).join('')}</div>`;
 if(k)h+=`<ul class="sets">${i.s.map((q,n)=>`<li><button type="button" data-a="edit:${L.id}:${i.m}:${n}"><i>${n+1}</i><b>${setT(m,q)}</b><small>${q.left===undefined?'':q.left>=4?'4번 넘게 남음':q.left+'번 남음'}</small><span>고치기</span></button>${B(`shot:${L.id}:${i.m}:${n}`,I('cam'),'cambtn'+(q.cam?' on':''),`aria-pressed="${!!q.cam}" aria-label="${n+1}세트를 촬영했어요"`)}</li>`).join('')}</ul>${L.items.some(q=>q.s.some(q=>q.cam))?'':'<p class="sub">영상을 찍은 세트는 카메라를 눌러 두세요. 끝나면 보낼 글을 만들어 드려요.</p>'}`;
 const p=hist(i.m)[0];if(p)h+=`<p class="sub">지난번 ${dateT(p.d)}: ${setsT(m,p.s)}</p>`;h+=rest;
 if(U.wl===0&&!(D.me.app||{}).wl)h+=`<p class="tip">이 화면에서는 휴대폰이 저절로 꺼질 수 있어요. 아이폰 설정의 디스플레이 및 밝기에서 자동 잠금을 5분으로 바꿔 두면 편해요. 꺼져도 남은 시간은 맞게 이어져요.${B('wl','알겠어요','lnk')}</p>`;
 /* 아래에 늘 붙어 있는 판: 지금 적을 숫자와 단추를 한눈에. 다 했으면 끝내기부터 */
 return h+`${B('add','다른 운동 더하기','ghost')}</div>`+(all&&!U.again?`<div class="dock">${B('end','운동 끝내기','btn big')}${B('again','한 세트 더 적기','x')}</div>`:`<div class="dock"><p class="sn"><b>${k+1}번째 세트</b> <span>목표 ${goalT(m,g)}</span></p><div class="inp${m.u==='kr'?' two':''}">${m.u==='kr'?st('kg',x.kg,m.each?'kg씩':'kg','무게'):''}${st('v',x.v,m.u==='s'?'초':m.side?'회씩':'회',m.u==='s'?'시간':'횟수')}</div>${B('log',g.rest&&!(L.items.every(q=>q===i?q.s.length+1>=q.n:done(q)))?'적고 '+restT(g.rest)+' 쉬기':'적기','btn big')}</div>`)}

/* 첫 세트를 하기 전의 안내: 얼마나 하는지, 어디로 가서 무엇을 챙기는지, 어떻게 하는지 */
function guide(i,m,g){const P=D.places[i.p],n=L.items.indexOf(i),was=L.items.filter(q=>q!==i&&q.s.length).sort((a,b)=>b.s[b.s.length-1].at-a.s[a.s.length-1].at)[0],moved=was&&was.p!==i.p&&D.places[was.p],o=was&&!moved&&P&&stand(P,was.m),from=P?o&&!o.raw?o.to:door(P)||null:null;
 return`<div class="body lead1">${moved?`<p class="good">${I('ok')}${E(moved.n)} 운동을 마쳤어요. 이제 ${E(ro(P.n))} 가요.</p>`:was&&done(was)&&D.moves[was.m]?`<p class="good">${I('ok')}${E(D.moves[was.m].n)} 끝!</p>`:''}<p class="ord">${n+1}번째 운동${P?', '+E(P.n):''}</p><h1 class="mv">${E(m.n)}</h1>${cells(m,g)}${m.warn?`<p class="warn">${E(m.warn)}</p>`:''}${goT(i.m,m,P,g,from,o&&o.raw?o.n:'')}${fixT(i.m,0)}${wayT(i.m,m,1)}${B('cam:'+i.m,I('cam')+'촬영 자리 보기','ghost shot')}</div><div class="dock">${B('go',I('play')+'1세트 시작','btn big')}</div>`}

const head=(t,x='')=>`<div class="hx"><h1>${t}</h1>${x||B('set',I('set'),'rb','aria-label="설정"')}</div>`;
function vLog(){const S=sessions();let h='<div class="body">'+head('기록');if(!S.length)return h+`<div class="none"><p>아직 기록이 없어요.<br>세트를 적으면 날짜별로 여기에 쌓여요.</p></div></div>`;
 const wk=new Date();wk.setDate(wk.getDate()-6);const a=S.filter(x=>x.d>=ymd(wk)),bk=(D.me.app||{}).bk,N=shots();h+=`<p class="sub">최근 7일 동안 ${new Set(a.map(x=>x.d)).size}일, ${a.reduce((t,x)=>t+setsN(x),0)}세트 했어요.</p>`;
 if(N.length)h+=`<section class="send"><h2>찍은 영상 ${N.length}개</h2><ol>${N.map(s=>{const m=D.moves[s.m]||{n:s.m,u:'kr'};return`<li><button type="button" data-a="edit:${s.l}:${s.m}:${s.n}"><b>${E(m.n)} ${s.n+1}세트</b><small>${setT(m,s.q)}, ${s.x.d===ymd()?'오늘':dateT(s.x.d)} ${hm(s.q.at)}</small></button></li>`}).join('')}</ol>${B('send:new',I('copy')+'보낼 글 복사','btn')}<p class="sub">${E(room())}에 붙이고, 영상을 위 순서대로 보내요. 고칠 점은 다음에 그 운동을 시작할 때 앱에서 봐요.</p></section>`;
 h+=`<div class="talk">${B('send:all',I('copy')+'최근 4주 기록 복사','ghost ic1')}<p class="sub">채팅에 붙이면 루틴과 무게를 상담할 수 있어요.</p></div>`+(S.length>4&&!(bk&&Date.now()-bk<30*864e5)?`<p class="tip">기록은 이 휴대폰에만 있어요. ${bk?'마지막 백업이 한 달을 넘었어요.':'한 번 백업해 두면 안전해요.'}${B('set','백업하러 가기','lnk')}</p>`:'');
 return h+S.slice(0,U.more||30).map(x=>{const mn=Math.max(1,Math.round((lastAt(x)-Date.parse(x.at))/60000));return`<section class="ses"><h2>${dateT(x.d)}<small>${E([...new Set(x.items.map(i=>i.p||x.place))].map(p=>(D.places[p]||{}).n).filter(Boolean).join('과 '))}, ${mn}분, ${setsN(x)}세트</small></h2>${x.items.map(i=>{const m=D.moves[i.m]||{n:i.m,u:'kr'};return`<div class="li">${B('move:'+i.m,E(m.n),'nm')}<div>${i.s.map((q,n)=>B(`edit:${x.id}:${i.m}:${n}`,setT(m,q)+(q.cam?I('cam'):''),'chip'+(q.cam?' cam':''))).join('')}</div></div>`}).join('')}${x.memo?`<p class="memo">${E(x.memo)}</p>`:''}${B('send:'+x.id,'이날 기록 복사','lnk out')}</section>`}).join('')+(S.length>(U.more||30)?B('older','더 보기','ghost'):'')+'</div>'}

/* ── 설정 ── */
function vSet(){const c=D.me.app||{},n=sessions().length;return`<div class="bar">${B('out:log',I('back'),'rb','aria-label="뒤로"')}<b>설정</b></div><div class="body"><h2>클로드와 이어짐</h2><p class="sub">${P0().length?'이어져 있어요. 앱을 열 때마다 새로 온 것을 확인해요.':'아직 받은 것이 없어요. 연결 코드를 클로드에게 보내 주세요.'}</p><div class="two">${B('pull','지금 확인','ghost')}${B('code','연결 코드 복사','ghost',my?'':'disabled')}</div><p class="sub mid" id="seen">${seenT()}</p>
 <h2>백업</h2><p class="sub">기록 ${n}번과 루틴, 고칠 점을 파일 하나로 저장해요. 기록은 이 휴대폰에만 있어서, 앱을 지우면 함께 사라져요.${c.bk?' 마지막 백업은 '+dateT(ymd(new Date(c.bk)))+'이에요.':''}</p><div class="two">${B('bk','백업 저장','ghost')}${B('ld','백업 가져오기','ghost')}</div>
 <h2>쉬는 시간이 끝나는 소리</h2><p class="sub">무음 스위치를 켜 두면 울리지 않아요.</p>${B('mute',c.mute?'소리 켜기':'소리 끄기','ghost')}<p class="sub mid ver">근력앱 ${V}</p></div>`}

/* ── 아래에서 올라오는 창 ── */
function sheet(){const s=U.sheet;if(!s)return panel('');let h='';
 if(s.k==='item'){const i=s.i;h=`<h2>${E(i.n)}</h2>${i.off?`<p class="warn"><b>지금은 못 쓸 수 있어요</b>${E(i.off)}</p>`:''}${i.ask?`<p class="sub">${E(i.ask)} 이름표를 찍어 보내 주면 방법을 넣어 드려요.</p>`:''}${i.t?`<p class="sub">${E(i.t)}</p>`:''}<div class="pick">${(i.mv||[]).filter(m=>D.moves[m]).map(id=>{const m=D.moves[id],q=hist(id)[0];return`<button type="button" data-a="move:${E(id)}"><span><b>${E(m.n)}</b><small>${q?'지난번 '+setsT(m,q.s):E(m.mu)}</small></span>${I('go')}</button>`}).join('')}</div>`}
 else if(s.k==='edit'){const x=find(s),m=D.moves[s.m]||{u:'kr'};if(!x){U.sheet=null;return sheet()}h=`<h2>${E(m.n)} ${s.n+1}세트 고치기</h2><div class="inp">${m.u==='kr'?`<label class="f">무게(kg)<input id="ed-kg" inputmode="decimal" value="${E(x.kg??'')}"></label>`:''}<label class="f">${m.u==='s'?'시간(초)':'횟수'}<input id="ed-v" inputmode="numeric" value="${E(m.u==='s'?x.sec:x.r)}"></label></div>${B(`shot:${s.id}:${s.m}:${s.n}`,I('cam')+(x.cam?'촬영한 세트예요':'이 세트를 촬영했어요'),'ghost shot'+(x.cam?' on':''),`aria-pressed="${!!x.cam}"`)}${B('esave','저장','btn')}${B('edel','이 세트 지우기','ghost red')}`}
 else if(s.k==='text')h=`<h2>글을 길게 눌러 복사해 주세요</h2><label class="f"><textarea rows="9" readonly>${E(s.t)}</textarea></label>`;
 else if(s.k==='bk')h=`<h2>백업 파일을 만들었어요</h2>${B('bk','파일 저장하기','btn')}`;
 else if(s.k==='end'){h=`<h2>운동을 끝낼까요?</h2><p class="sub">${setsN(L)}세트를 적었어요. ${L.items.every(done)?'':'아직 남은 세트가 있어요. 적은 것만 저장돼요.'}</p><label class="f">오늘 느낌이나 아팠던 곳(안 적어도 돼요)<textarea id="memo" rows="3">${E(L.memo)}</textarea></label>${B('fin','끝내기','btn')}${B('close','계속하기','ghost')}`}
 else if(s.k==='zero')h=`<h2>적은 세트가 없어요</h2>${B('drop','기록 없이 끝내기','btn')}${B('close','계속하기','ghost')}`;
 else if(s.k==='add'){const p=D.places[L.place]||{},a=[...new Set((p.items||[]).flatMap(i=>i.mv||[]))].filter(m=>D.moves[m]&&!L.items.some(i=>i.m===m));h=`<h2>더할 운동</h2><div class="chips">${a.map(m=>B('start:'+m,E(D.moves[m].n),'chip')).join('')}</div>`}
 else if(s.k==='cam'){const w=where(s.m);h=`<h2>${E(D.moves[s.m].n)} 촬영 자리</h2>${camT(s.m,D.moves[s.m],w.find(x=>x.p===L?.place)||w[0])}`}
 panel(h+(/^(end|zero)$/.test(s.k)?'':B('close','닫기','x')))}
const find=s=>{const x=L&&L.id===s.id?L:D.logs[s.id],i=x&&x.items.find(i=>i.m===s.m);return i&&i.s[s.n]};
function change(s,f,soft){if(L&&L.id===s.id){const i=L.items.find(i=>i.m===s.m);f(i.s);if(L.ask&&!soft)L.ask=null;put()}else{const x=JSON.parse(JSON.stringify(D.logs[s.id])),i=x.items.find(i=>i.m===s.m);f(i.s);x.items=x.items.filter(i=>i.s.length);save('logs/'+s.id,x.items.length?x:null)}}
function toast(t,act){U.undo=act;note(`<span>${E(t)}</span>${act?B('undo','되돌리기'):''}`,act?7000:2600)}
const cfg=o=>save('me/app',{...(D.me.app||{}),...o});

/* ── 누르기 ── */
const A={
 tab:h=>go(h==='map'?(U.place||'map'):h,'fade'),set:()=>go('set'),out:h=>go(h,'out'),place:p=>{U.place=p;pos.map=0;shown=null;flip(render,'fade')},whole:()=>{U.whole=!U.whole;flip(render,'fade')},on:i=>{U.on=+i;U.place=null;flip(render,'fade')},pin:m=>{const v=m.split(',');U.from='map';if(v.length<2)return go('x-'+v[0]);U.sheet={k:'item',i:{n:'여기서 하는 운동',mv:v}};sheet()},
 move:m=>go('x-'+m),back:()=>go(U.from==='now'&&L?'now':U.from==='log'?'log':'map','out'),begin:d=>beginDay(d),
 start:m=>{const w=where(m),dy=(week()[0]||{}).k,Y=dy&&D.plan.now.days[dy];if(!L&&Y&&Y.items.some(i=>i.m===m))return beginDay(dy,m);begin((w.find(x=>x.p===U.place)||w[0]||{}).p||U.place,null,[m],m,route()==='x')},cur:m=>{L.i=L.items.findIndex(i=>i.m===m);cur().go=1;put();go('now','up')},go:()=>{cur().go=1;L.rest=null;put();sound();flip(()=>render(1),'fade')},fold:()=>go('map','down'),
 it:n=>{L.i=+n;put();flip(()=>render(1),'fade')},log,again:()=>{U.again=1;flip(render,'fade')},full:m=>{U.full[m]=!wide(tips(m),m,cur().s.length);flip(render,'fade')},more:()=>{L.rest.end+=3e4;L.rest.dur+=30;put();render()},skip:()=>{L.rest=null;put();flip(render,'fade')},
 left:v=>{const[a,b]=L.ask;L.items[a].s[b].left=+v;L.ask=null;put();flip(render,'fade')},rest:s=>{const i=cur();cfg({rest:{...((D.me.app||{}).rest||{}),[i.m]:+s}});if(L.rest&&+s){L.rest.end+=(+s-L.rest.dur)*1000;L.rest.dur=+s;put()}render()},
 step:(k,d)=>{const m=D.moves[cur().m],x=inp(),st=k==='kg'?(m.inc||2.5):m.u==='s'?5:1;x[k]=num(x[k])?Math.max(0,+(+x[k]+d*st).toFixed(2)):Math.max(0,+(m.start||10));const el=$('#in-'+k);el.value=x[k];refit(el)},
 mute:()=>{const q=!(D.me.app||{}).mute;cfg({mute:q});if(!q){sound();beep()}toast(q?'끝나는 소리를 껐어요':'끝나는 소리를 켰어요');render()},wl:()=>{cfg({wl:1});render()},
 add:()=>{U.sheet={k:'add'};sheet()},cam:m=>{U.sheet={k:'cam',m};sheet()},end:()=>{U.sheet={k:setsN(L)?'end':'zero'};sheet()},close:()=>{U.sheet=null;sheet()},
 fin:()=>{L.memo=$('#memo').value.trim().slice(0,1000);L.end=new Date().toISOString();L.rest=null;delete L.ask;const n=setsN(L);put();L=null;keep('gym-live',null);U.inp={};U.full={};U.on=0;U.place=null;pos['#log']=0;wake(false);go('log','down');toast(n+'세트를 저장했어요')},drop:()=>{L=null;keep('gym-live',null);U.inp={};U.full={};wake(false);go('map','down')},
 edit:(id,m,n)=>{U.sheet={k:'edit',id,m,n:+n};sheet()},
 esave:()=>{const s=U.sheet,m=D.moves[s.m]||{u:'kr'},v=+$('#ed-v').value,k=$('#ed-kg'),kg=k?+k.value.replace(',','.')||0:0;if(!(v>0)||v%1||v>1200||kg>400||kg<0){toast('숫자를 확인해 주세요');return}change(s,S=>{Object.assign(S[s.n],m.u==='kr'?{kg,r:v}:m.u==='s'?{sec:v}:{r:v})});U.sheet=null;render();toast('고쳤어요')},
 edel:()=>{const s=U.sheet,b=JSON.stringify(L&&L.id===s.id?L:D.logs[s.id]);change(s,S=>S.splice(s.n,1));U.sheet=null;render();toast('세트를 지웠어요',()=>{const x=JSON.parse(b);if(L&&L.id===s.id){L=x;put()}else save('logs/'+s.id,x);render()})},
 undo:()=>{const f=U.undo;note('');f&&f()},older:()=>{U.more=(U.more||30)+30;render()},
 shot:(id,m,n)=>{const s={id,m,n:+n},q=find(s);if(!q)return;const on=!q.cam;change(s,S=>{if(on)S[s.n].cam=1;else delete S[s.n].cam},1);if(U.sheet)U.sheet=null;render();toast(on?'촬영한 세트로 표시했어요':'촬영 표시를 뺐어요')},
 code:()=>my&&copy('근력앱 연결 코드예요. GitHub happysmin06-web/form 저장소의 CLAUDE.md대로 이어 주세요.\n'+my.code,'복사했어요. '+room()+'에 붙여 넣어 주세요'),pull:()=>{const w=$('#seen');if(w)w.textContent='확인하는 중이에요';sync(1)},
 send:async w=>{const N=w==='new'?shots():filmed().filter(s=>s.l===w),X=w==='new'?[...new Set(N.map(s=>s.l))].map(l=>sessions().find(x=>x.id===l)):w==='all'?sessions().filter(x=>Date.now()-Date.parse(x.at)<28*864e5).reverse():[sessions().find(x=>x.id===w)];if(!X.length||!X[0])return;const ok=await copy(letter(N,X),'복사했어요. '+room()+(N.length?'에 붙이고 영상을 함께 보내요':'에 붙여 넣어 주세요'));for(const s of N)change({id:s.l,m:s.m,n:s.n},S=>{S[s.n].cam=2},1);if(ok&&N.length)flip(render,'fade')},
 bk:async()=>{try{const f=U.file||new File([await store.pack()],'근력앱 백업 '+ymd()+'.json',{type:'application/json'});U.file=null;if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]})}catch(e){if(e.name!=='NotAllowedError')throw e;U.file=f;U.sheet={k:'bk'};return sheet()}}else{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)}U.sheet=null;cfg({bk:Date.now()});render()}catch(e){if(e.name!=='AbortError')toast('백업을 만들지 못했어요')}},ld:()=>{const i=$('#load');i.value='';i.click()},
 here:()=>{try{sessionStorage.setItem('here','1')}catch(e){}boot()}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b){const[a,...r]=b.dataset.a.split(':');if(a==='move')U.from=route();A[a]&&A[a](...r);return}
 const m=e.target.closest('.mapbox');if(m&&m.dataset.map){const P=D.places[m.dataset.map],i=GymMap.hit(m.querySelector('svg'),P,e);if(i)tap(i)}});
function tap(i){const v=(i.mv||[]).filter(m=>D.moves[m]);if(v.length===1&&!i.off){U.from='map';go('x-'+v[0])}else{U.sheet={k:'item',i};sheet()}}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&U.sheet)A.close();if(e.key!=='Enter'&&e.key!==' ')return;const q=e.target.closest&&e.target.closest('.fix[data-a]');if(q){e.preventDefault();return q.click()}const g=e.target.closest&&e.target.closest('[data-item]');const a=e.target.closest&&e.target.closest('g[data-a]');if(a){e.preventDefault();return a.dispatchEvent(new MouseEvent('click',{bubbles:true}))}if(g){e.preventDefault();const P=D.places[g.closest('.mapbox').dataset.map];tap(P.items.find(i=>i.id===g.dataset.item))}else if(e.target.dataset&&e.target.dataset.in&&e.key==='Enter')e.target.blur()});
document.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.in;if(k&&L){inp()[k]=e.target.value.replace(',','.').replace(/[^\d.]/g,'');refit(e.target)}});
document.addEventListener('focusin',e=>{if(e.target.dataset&&e.target.dataset.in)e.target.select()});
addEventListener('hashchange',()=>{const h=way;way='';flip(render,h)});
document.addEventListener('touchstart',()=>{},{passive:true});      // 아이폰은 이것이 있어야 누르는 동안의 모양(:active)을 보여 준다

$('#load').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];if(!f)return;try{const t=await f.text(),n=await store.unpack(t,true);if(n===null)throw 0;if(!n)return toast('새로 가져올 것이 없어요');await store.unpack(t);for(const[p,x]of Object.entries(await store.all()))lay(p,x);render();toast(n+'개를 가져왔어요')}catch(e){toast('근력앱의 백업 파일이 아니에요')}});

/* ── 새 판: 운동 중이 아니고 쉬고 있을 때만 바꿔 연다 ── */
let stale=false;const turn=()=>{if(stale&&!L&&!U.sheet&&/^(map|log)$/.test(route())&&!/INPUT|TEXTAREA/.test((document.activeElement||{}).tagName))location.reload()};
if('serviceWorker'in navigator&&(location.hostname!=='localhost'||location.search.includes('sw'))){const had=!!navigator.serviceWorker.controller;navigator.serviceWorker.register('sw.js').then(r=>document.addEventListener('visibilitychange',()=>{if(!document.hidden){r.update().catch(()=>{});turn()}})).catch(()=>{});navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had){stale=true;turn()}})}

/* 사파리에서 열면 홈 화면에 넣는 법부터: 홈 화면 앱은 저장소가 따로라서, 그 안에서 이어야 한다 */
const vInstall=()=>`<div class="top inst"><img src="icons/g-180.png" width="92" height="92" alt=""><h1>홈 화면에 넣어 주세요</h1></div><div class="body"><p class="sub">홈 화면 아이콘으로 열면 앱처럼 쓸 수 있어요. 기록도 그 안에 저장돼요.</p><ol class="how join"><li>사파리에서 <b>공유</b> 단추를 눌러요.</li><li><b>홈 화면에 추가</b>를 눌러요.</li><li>홈 화면의 <b>근력앱</b> 아이콘으로 열어요.</li></ol>${B('here','이 브라우저에서 그냥 쓰기','ghost')}</div>`;
function boot(){let here=false;try{here=sessionStorage.getItem('here')==='1'}catch(e){}if(!solo&&!here&&/iPhone|iPad|iPod/.test(navigator.userAgent)){$('#view').innerHTML=vInstall();$('#tabs').hidden=true;return}render();load()}
if(solo)document.documentElement.classList.add('sa');boot();
