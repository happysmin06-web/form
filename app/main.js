/* 근력앱: 지도에서 기구를 눌러 방법과 촬영 자리를 보고, 세트를 적고, 쉬는 시간을 재고, 클로드가 넣어 준 분석을 본다.
   기록은 모두 이 휴대폰 안에 있다(store.js). 이 파일에는 화면과 계산만 있다.
     places/이름   지도 (map.js 맨 위에 모양 설명)            moves/이름   운동 (방법, 주의점, 촬영, 그림). 기본은 data/moves.json
     plan/now     루틴 {n, note, at, week:{'1':['A','B']…}, days:{A:{n, why, place, items:[{m, p, n, lo, hi, kg, rest, tip}]}}}  요일 0=일. 후보가 여럿이면 돌아가며
                  p는 그 운동만 하는 곳이 다를 때(집에서 먼저 하고 헬스장으로). kg를 바꾸면 다음 목표가 그 무게로 바뀌고, 그대로 두면 앱이 스스로 올린다
     logs/날짜-시각  한 번의 운동 {d, at, end, place, day, items:[{m, p, n, pk 그때 루틴의 무게, s:[{kg, r, sec, left 남은 횟수, at, cam 1 찍음 2 보냄}]}], memo}
     plan/chat    보낼 클로드 대화방 {n 이름}. 없으면 '클로드 채팅'
     feedback/이름  영상 분석 (fb.js 맨 위에 모양 설명)         me/app  쉬는 시간, 소리 같은 설정 */
import { GymMap } from './map.js';
import { Fig } from './figure.js';
import * as store from './store.js';
import * as link from './link.js';
import * as Fb from './fb.js';

const V='2.2.0';
const $=(s,r=document)=>r.querySelector(s),E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const pad=n=>String(n).padStart(2,'0'),ymd=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const WD='일월화수목금토',num=x=>x!==''&&x!=null&&isFinite(x),nk=x=>+(+x).toFixed(2)+'',mmss=s=>Math.floor(s/60)+':'+pad(s%60),restT=s=>!s?'안 쉼':s<120?s+'초':Math.floor(s/60)+'분'+(s%60?' '+s%60+'초':'');
const has=w=>{const c=String(w).charCodeAt(String(w).length-1);return c>=0xac00&&c<=0xd7a3&&(c-0xac00)%28>0},ya=w=>w+(has(w)?'이에요':'예요');
const dateT=d=>{const[y,m,k]=d.split('-').map(Number);return m+'월 '+k+'일('+WD[new Date(y,m-1,k).getDay()]+')'};
const PART={chest:'가슴',back:'등',sh:'어깨',arm:'팔',leg:'하체',core:'배와 허리'};
const D={places:{},moves:{},plan:{},logs:{},feedback:{},me:{}};               // 저장소에 있는 문서들
const U={place:null,day:null,sheet:null,inp:{},wl:null,old:0};                // 화면 상태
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
 ready=true;pump();if(resume()&&!location.hash)go('now');else render();sync();navigator.storage&&navigator.storage.persist&&navigator.storage.persist().catch(()=>{})}

/* ── 클로드가 넣어 준 것 받기: 앱을 열 때마다, 기다리는 분석이 있으면 30초마다 ── */
async function sync(loud){if(!ready)return;
 try{if(!my){my=await link.me();if(route()==='map'&&!P0().length||route()==='set')fresh()}const M=await link.pull();for(const m of M)for(const[p,x]of Object.entries(m.docs))lay(p,x);
  if(M.length){fresh();toast(M[M.length-1].say||'새로 들어왔어요')}else if(loud)toast('아직 새로 온 것이 없어요')}
 catch(e){if(loud)toast('지금은 확인할 수 없어요. 인터넷 연결을 봐 주세요.')}
 const w=$('#seen');if(w)w.textContent=seenT()}
const seenT=()=>link.seen.at?(link.seen.ok?'방금 확인했어요':'확인하지 못했어요. 인터넷 연결을 봐 주세요'):'';
setInterval(()=>{if(document.hidden||!ready)return;const r=route(),w=!P0().length||shots().some(s=>s.q.cam===2);if(Date.now()-link.seen.at>(w&&(r==='fb'||r==='map')?25e3:15*60e3))sync()},5000);

/* ── 촬영한 세트와 분석 ── */
const fbOf=(l,m,n)=>Object.keys(D.feedback).find(k=>{const f=D.feedback[k];return f.m===m&&f.s&&f.s.l===l&&f.s.n===n});
const shots=()=>{const o=[],old=Date.now()-14*864e5;for(const x of sessions())for(const i of x.items)(i.s||[]).forEach((q,n)=>{if(q.cam&&(q.at||0)>old&&!fbOf(x.id,i.m,n))o.push({l:x.id,x,m:i.m,n,q})});return o.sort((a,b)=>a.q.at-b.q.at)};
const hm=t=>{const d=new Date(t);return pad(d.getHours())+':'+pad(d.getMinutes())},md=d=>d.slice(5).replace('-','/').replace(/^0|(?<=\/)0/g,'');
/* 글을 붙여 넣을 곳. 방을 헷갈리지 않게 이름을 보여 준다 */
const room=()=>(D.plan.chat||{}).n||'클로드 채팅';
/* 몇 번 더 할 수 있었는지. 하나도 안 적었으면 비운다 */
const leftT=S=>S.some(q=>q.left!==undefined)?' (남은 횟수 '+S.map(q=>q.left===undefined?'?':q.left>=4?'4+':q.left).join(', ')+')':'';
/* 클로드에게 보낼 글: 어느 세트의 영상인지 알 수 있게 이름을 함께 적는다 */
function letter(S,X){const T=['근력앱에서 보내요. '+(S.length?'영상을 분석해서 앱에 바로 넣어 주세요.':'기록을 보고 고칠 것이 있으면 알려 주세요.'),'방법은 GitHub happysmin06-web/form 저장소의 CLAUDE.md에 있어요.'];
 if(S.length)T.push('','찍은 세트(영상을 이 순서로 붙였어요)',...S.map((s,k)=>{const m=D.moves[s.m]||{n:s.m,u:'kr'};return`${k+1}. ${m.n} ${s.n+1}세트 · ${setT(m,s.q)}${s.q.left===undefined?'':' · '+(s.q.left>=4?'4번 넘게':s.q.left+'번')+' 남음'} · ${md(s.x.d)} ${hm(s.q.at)} · ${s.l}/${s.m}/${s.n}`}));
 for(const x of X)T.push('',dateT(x.d)+' 기록 · '+x.id,...x.items.map(i=>{const m=D.moves[i.m]||{n:i.m,u:'kr'};return'- '+m.n+': '+setsT(m,i.s)+leftT(i.s)}),...(x.memo?['메모: '+x.memo]:[]));return T.join('\n')}
async function copy(t,ok){try{await navigator.clipboard.writeText(t);toast(ok);return true}catch(e){U.sheet={k:'text',t};sheet();return false}}

/* ── 스쿼트는 앱 안에서 바로 분석(scan.js). 다른 화면을 봐도 계속된다 ── */
const SQ=['goblet','airsquat'];let Scan=null,job=null;      // job {m, s 세트, file, state form·run·fail, pct, say, why, how, stop}
/* 방금 한 세트 가운데 아직 분석이 없는 것 */
const recent=m=>sessions().filter(x=>Date.now()-lastAt(x)<432e5).flatMap(x=>x.items.filter(i=>i.m===m).flatMap(i=>i.s.map((q,n)=>({l:x.id,n,q})))).filter(s=>!fbOf(s.l,m,s.n)).sort((a,b)=>b.q.at-a.q.at);
function scan(file,m,s){if(job&&job.state==='run')return toast('먼저 하던 분석이 끝나면 해 주세요');const h=(D.me.app||{}).h,C=s?[]:recent(m);job={m,s:s||(C[0]?{l:C[0].l,n:C[0].n}:null),file,ask:!s&&C.length>0,state:h&&!C.length?'run':'form',pct:0,say:'영상을 여는 중이에요',stop:{aborted:false}};go('scan');if(job.state==='run')work(job)}
async function work(J){const put=(p,t)=>{J.pct=p;J.say=t;const a=$('#sc-p'),b=$('#sc-b'),c=$('#sc-t');if(a){a.textContent=Math.min(99,Math.floor(p*100));b.style.width=p*100+'%';c.textContent=t}},paint=(img,q)=>{const c=$('#sc-c');if(!c)return;if(c.width!==img.width/2){c.width=img.width/2;c.height=img.height/2}const g=c.getContext('2d');g.drawImage(img,0,0,c.width,c.height);if(q)Scan.bones(g,q,c.width,c.height)};let clip=null;wake(true);
 try{Scan??=await import('./scan.js');clip=await Scan.Clip.open(J.file);await clip.grab(Math.round(clip.N*.4)).then(()=>paint(clip.canvas));
  const o=await Scan.scan(clip,{height:(D.me.app||{}).h,bare:J.m==='airsquat',past:Object.entries(D.feedback).filter(([,f])=>f.m===J.m&&f.raw&&!(f.fix||[]).length).sort((a,b)=>a[1].at<b[1].at?1:-1).slice(0,6).map(([,f])=>f.raw),tell:put,paint,stop:J.stop});
  if(!o){job=null;if(route()==='scan')go('fb');return}
  const x=J.s&&sessions().find(x=>x.id===J.s.l),q=J.s&&find({id:J.s.l,m:J.m,n:J.s.n}),t=new Date(),id=J.s?`${J.s.l}-${J.m}-${J.s.n}`:`${ymd(t).replace(/-/g,'')}-${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}-${J.m}`,N=o.doc.raw.reps.length;
  if(q&&q.r&&q.r!==N)o.doc.mind=`적은 횟수는 ${q.r}회인데 영상에서는 ${N}회를 찾았어요. 같은 세트의 영상인지 확인해 주세요.`;
  await store.add(o.files.map(([n,b])=>[id+'/'+n,b]));U.film={id,file:J.file};job=null;const on=route()==='scan';
  save('feedback/'+id,{m:J.m,d:x?x.d:(clip.meta||{}).date||ymd(),at:t.toISOString(),...(J.s?{s:J.s}:{}),...(q&&q.kg?{kg:q.kg}:{}),r:N,...o.doc,pics:o.doc.pics.map(p=>({...p,f:id+'/'+p.f})),...(on?{}:{new:1})});if(on){U.fromF='fb';history.replaceState(null,'','#f-'+id);render()}else{fresh();toast('스쿼트 분석이 끝났어요')}}
 catch(e){console.warn(e);if(job===J){J.state='fail';J.why=e.why||String(e.message||'분석을 끝내지 못했어요');J.how=e.how||(e.why?'':'사진 앱에서 재생되는 영상인지 확인해 주세요.');if(route()==='scan')render();else toast('분석을 끝내지 못했어요')}}
 finally{if(clip)clip.close();if(!L)wake(false)}}
function vScan(){const J=job,m=D.moves[J.m],top=`<div class="bar">${B('tab:fb',I('back'),'rb','aria-label="뒤로"')}<b>영상 분석</b></div>`,nm=E(m.n)+(J.s?` ${J.s.n+1}세트`:'');
 if(J.state==='run')return top+`<div class="body scan"><p class="sub mid">${nm}</p><div class="cv"><canvas id="sc-c"></canvas></div><p class="pct"><b id="sc-p">${Math.floor(J.pct*100)}</b>%</p><div class="ledl"><i id="sc-b" style="width:${J.pct*100}%"></i></div><p class="mid" id="sc-t">${E(J.say)}</p><p class="sub mid">다른 화면을 봐도 계속돼요. 앱은 켜 두세요.</p>${B('sstop','멈추기','ghost')}</div>`;
 if(J.state==='fail')return top+`<div class="body"><h1>${E(J.why)}</h1>${J.how?`<p class="sub">${E(J.how)}</p>`:''}${B('scan:'+J.m+(J.s?`:${J.s.l}:${J.s.n}`:''),'다른 영상 고르기','btn')}${B('cam:'+J.m,I('cam')+'촬영 자리 보기','ghost shot')}${B('sdrop','그만두기','ghost')}</div>`;
 return top+`<div class="body"><h1>${E(m.n)}</h1>${J.ask?`<h2>어느 세트예요?</h2><div class="days">${recent(J.m).slice(0,6).map(s=>B(`sset:${s.l}:${s.n}`,`${s.n+1}세트, ${setT(m,s.q)}`,J.s&&J.s.l===s.l&&J.s.n===s.n?'on':'')).join('')}${B('sset::','기록에 없는 세트',J.s?'':'on')}</div>`:''}<label class="f">키(cm)<input id="sc-h" inputmode="numeric" value="${E((D.me.app||{}).h||'')}" placeholder="예: 170"></label><p class="sub">길이를 어림할 때 써요. 이 휴대폰에만 저장해요.</p>${B('srun','분석 시작','btn')}</div>`}
/* 저장해 둔 뼈대를 영상에 겹쳐 튼다. 영상은 저장하지 않으니, 나중에 볼 때는 같은 영상을 다시 고른다 */
async function film(id,file){try{Scan??=await import('./scan.js');const b=await store.file(id+'/film');if(!b)return toast('겹쳐 볼 움직임이 없어요');const no=await Scan.film(file,b);if(no)toast(no);else U.film={id,file}}catch(e){console.warn(e);toast('영상을 열지 못했어요')}}

/* ── 기록 읽기 ── */
const lastAt=x=>{let t=Date.parse(x.at)||0;for(const i of x.items||[])for(const s of i.s||[])t=Math.max(t,s.at||0);return t};
const sessions=()=>Object.entries(D.logs).map(([id,x])=>({id,...x})).filter(x=>(x.items||[]).some(i=>(i.s||[]).length)).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
const hist=m=>sessions().filter(x=>!L||x.id!==L.id).map(x=>{const q=x.items.filter(i=>i.m===m),s=q.flatMap(i=>i.s||[]);return s.length?{id:x.id,d:x.d,at:lastAt(x),pk:q[0].pk,s}:null}).filter(Boolean);
const setT=(m,s)=>m.u==='s'?s.sec+'초':m.u==='r'?s.r+'회':(+s.kg?nk(s.kg)+'kg':'맨몸')+' × '+s.r;
const setsT=(m,S)=>{if(m.u!=='kr')return S.map(s=>m.u==='s'?s.sec+'초':s.r).join(', ')+(m.u==='r'?'회':'');const g=[];for(const s of S){const k=+s.kg||0,q=g[g.length-1];q&&q[0]===k?q[1].push(s.r):g.push([k,[s.r]])}return g.map(([k,r])=>(k?nk(k)+'kg':'맨몸')+' × '+r.join(', ')).join(' · ')};
const goalT=(m,g)=>g.n+'세트 × '+(g.lo?(g.lo===g.hi||!g.hi?g.lo:g.lo+'~'+g.hi)+(m.u==='s'?'초':'회'):'2회 남길 때까지')+(m.side?' (한쪽씩)':'');

/* ── 루틴: 오늘 할 날과 이번 목표 ── */
function pickDay(c){if(!c.length)return null;const x=sessions().find(x=>c.includes(x.day));return!x||c.length<2?c[0]:x.d===ymd()?x.day:c[(c.indexOf(x.day)+1)%c.length]}
const dayOf=(d=new Date())=>{const P=D.plan.now;return P?pickDay((P.week||{})[d.getDay()]||[]):null};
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

/* ── 지금 하는 운동 ── */
const cur=()=>L&&L.items[L.i],done=i=>i.s.length>=i.n,setsN=x=>x.items.reduce((a,i)=>a+i.s.length,0);
const spot=(m,dy,pl)=>{const Y=D.plan.now&&D.plan.now.days[dy],i=Y&&Y.items.find(i=>i.m===m);return i?i.p||Y.place:pl},item=(m,dy,pl)=>({m,n:goal(m,dy).n,p:spot(m,dy,pl),pk:(planItem(m,dy)||planItem(m)||{}).kg??null,s:[]});
function begin(place,dy,ids,first=ids[0]){const t=new Date();if(!L)L={id:ymd(t).replace(/-/g,'')+'-'+pad(t.getHours())+pad(t.getMinutes())+pad(t.getSeconds()),d:ymd(t),at:t.toISOString(),end:null,place,day:null,items:[],i:0,rest:null,memo:''};
 if(dy)L.day=dy;for(const m of ids)if(!L.items.some(i=>i.m===m))L.items.push(item(m,dy,place));
 L.i=L.items.findIndex(i=>i.m===first);if(cur().p)L.place=cur().p;put();wake(true);sound();go('now')}
/* 오늘 루틴으로 시작: 오늘 이미 한 것은 빼고, 고른 운동(m)이나 첫 운동부터 */
function beginDay(dy,m){const Y=D.plan.now.days[dy],u=Y.items.filter(i=>D.moves[i.m]&&(!didToday(i)||i.m===m)),l=(u.length?u:Y.items).map(i=>i.m);begin(Y.place,dy,l,m||l[0])}
function put(){if(!L){keep('gym-live',null);return}keep('gym-live',L);if(setsN(L)||D.logs[L.id]){const{id,i,ask,...d}=L;save('logs/'+id,JSON.parse(JSON.stringify({...d,items:d.items.filter(x=>x.s.length)})))}}
/* 앱이 꺼졌다 켜졌을 때: 3시간 안에 하던 운동이면 이어서 */
function resume(){if(L||U.old)return 0;U.old=1;const x=read('gym-live');if(x&&x.items&&!x.end&&Date.now()-Math.max(lastAt(x),Date.parse(x.at))<108e5){L=x;return 1}
 const s=sessions()[0];if(s&&!s.end&&Date.now()-lastAt(s)<108e5){L={i:s.items.length-1,...JSON.parse(JSON.stringify(s))};const P=D.plan.now,d=P&&L.day&&P.days[L.day];if(d){for(const i of d.items)if(!L.items.some(x=>x.m===i.m))L.items.push(item(i.m,L.day,d.place))}return 1}return 0}
function inp(){const i=cur(),m=D.moves[i.m];if(!U.inp[i.m]){const g=goal(i.m,L.day),s=i.s[i.s.length-1];U.inp[i.m]=s?{kg:s.kg??'',v:(m.u==='s'?s.sec:s.r)??''}:{kg:g.kg??m.start??'',v:g.v??m.start??''}}return U.inp[i.m]}
function log(){const i=cur(),m=D.moves[i.m],x=inp(),v=+x.v,kg=+x.kg||0;sound();
 if(!(v>0)){toast(m.u==='s'?'버틴 시간을 넣어 주세요':'횟수를 넣어 주세요');return}if(m.u==='kr'&&!num(x.kg)&&m.start){toast('무게를 넣어 주세요');return}if(v>(m.u==='s'?1200:200)||kg>400||v%1){toast('숫자를 한 번 확인해 주세요');return}
 i.s.push({...(m.u==='kr'?{kg,r:v}:m.u==='s'?{sec:v}:{r:v}),at:Date.now()});L.ask=[L.i,i.s.length-1];const g=goal(i.m,L.day);
 const all=L.items.every(done);L.rest=!all&&g.rest?{end:Date.now()+g.rest*1000,dur:g.rest}:null;U.rang=0;
 if(i.s.length===i.n&&!all){const n=L.items.findIndex((q,k)=>k>L.i&&!done(q));L.i=n>=0?n:L.items.findIndex(q=>!done(q));const to=cur().p;
  if(to&&to!==i.p){L.rest=null;L.ask=null;L.place=U.place=to;U.hop=i.p;U.day=null;put();return go('map')}toast(m.n+' 끝! 다음은 '+D.moves[cur().m].n)}
 put();wake(true);render(1)}
const left=()=>L&&L.rest?Math.ceil((L.rest.end-Date.now())/1000):null;
setInterval(()=>{const s=left();if(s==null)return;const el=$('#led');if(s<=0&&!U.rang){U.rang=1;if(s>-3)beep();render()}else if(el){const t=s>0?mmss(s):'+'+mmss(-s);if(el.dataset.t!==t){el.dataset.t=t;el.innerHTML=led(t);const b=$('#ledb');if(b)b.style.width=Math.max(0,Math.min(100,s/L.rest.dur*100))+'%'}}else{const m=$('#mini b');if(m)m.textContent=s>0?'쉬는 중 '+mmss(s):'쉬는 시간 끝'}},250);
/* 끝나는 소리: 음악을 끊지 않고, 무음 스위치를 켜 두면 울리지 않는다 */
let AC=null;function sound(){if((D.me.app||{}).mute)return;try{if(!AC){if(navigator.audioSession)navigator.audioSession.type='ambient';AC=new(window.AudioContext||window.webkitAudioContext)()}AC.resume()}catch(e){}}
function beep(){if(!AC||(D.me.app||{}).mute)return;try{const t=AC.currentTime;[0,.2,.4].forEach((d,k)=>{const o=AC.createOscillator(),g=AC.createGain();o.frequency.value=k<2?880:1320;g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(.25,t+d+.02);g.gain.exponentialRampToValueAtTime(.0001,t+d+(k<2?.13:.4));o.connect(g).connect(AC.destination);o.start(t+d);o.stop(t+d+.45)})}catch(e){}}
let WL=null;async function wake(on){try{if(!on){WL&&WL.release();WL=null;return}if(WL||document.hidden)return;if(!navigator.wakeLock)throw 0;WL=await navigator.wakeLock.request('screen');WL.addEventListener('release',()=>{WL=null});U.wl=1}catch(e){if(U.wl!==0){U.wl=0;if(route()==='now')render()}}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(L)wake(true);pump();if(route()==='now')render();if(Date.now()-link.seen.at>15e3)sync()}});

/* ── 화면 ── */
const wd=v=>Math.max(1,String(v).length*.6+.2).toFixed(2)+'em';
const ico={home:'M4 11l8-7 8 7v9h-5v-6H9v6H4z',back:'M15 5l-7 7 7 7',down:'M6 9l6 6 6-6',go:'M9 5l7 7-7 7',ok:'M5 12.5l4.5 4.5L19 7.5',map:'M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14',log:'M7 4h10a2 2 0 012 2v14H5V6a2 2 0 012-2zM9 9h6M9 13h6M9 17h3',play:'M8 5l11 7-11 7z',cam:'M4 8h3l2-3h6l2 3h3v11H4zM12 10a3.5 3.5 0 100 7 3.5 3.5 0 000-7',bell:'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4',mute:'M6 16V11a6 6 0 0112 0v5l2 2H4zM4 4l16 17',an:'M4 4v16h16M8 15l3.5-4.5 3 2.5L20 7',set:'M4 7h8M18 7h2M4 17h2M12 17h8M15 4.5v5M9 14.5v5',del:'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5'};
const I=k=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ico[k]}"/></svg>`,B=(a,t,c='',x='')=>`<button type="button" data-a="${a}" class="${c}" ${x}>${t}</button>`;
/* 헬스장 벽시계처럼 붉은 일곱 조각 숫자 */
const SEG={0:'abcdef',1:'bc',2:'abged',3:'abgcd',4:'fgbc',5:'afgcd',6:'afgedc',7:'abc',8:'abcdefg',9:'abcdfg'},SP={a:'M5 2H25L21 7H9Z',b:'M26 3V25L22 22V8Z',c:'M26 29V51L22 46V32Z',d:'M5 52H25L21 47H9Z',e:'M4 29V51L8 46V32Z',f:'M4 3V25L8 22V8Z',g:'M8 27L11 24H19L22 27L19 30H11Z'};
function led(t){let x=0,s='';for(const c of t){if(c===':'){s+=`<g transform="translate(${x} 0)" class="on"><rect x="3" y="15" width="6" height="6"/><rect x="1" y="34" width="6" height="6"/></g>`;x+=13}else if(c==='+'){s+=`<path transform="translate(${x} 0)" class="on" d="M8 20h5v5h5v5h-5v5H8v-5H3v-5h5z"/>`;x+=22}else{s+=`<g transform="translate(${x} 0)">`+Object.keys(SP).map(k=>`<path d="${SP[k]}" class="${SEG[c].includes(k)?'on':'offs'}"/>`).join('')+'</g>';x+=32}}return`<svg viewBox="-2 0 ${x+2} 54" role="img" aria-label="${t}"><g transform="skewX(-5) translate(4 0)">${s}</g></svg>`}
const route=()=>{const h=location.hash.slice(1);return/^(log|fb|set)$/.test(h)||h==='now'&&L||h==='scan'&&job?h:h==='scan'?'fb':h.startsWith('x-')&&D.moves[h.slice(2)]?'x':h.startsWith('f-')&&D.feedback[h.slice(2)]?'f':'map'};
const go=h=>{U.sheet=null;if(location.hash.slice(1)===h)render(1);else location.hash=h};
const pos={};let shown=null;
/* 저장소에서 새로 온 것: 입력하는 중이면 다 쓸 때까지 기다린다 */
let wait=false;function fresh(){const a=document.activeElement;if(a&&/INPUT|TEXTAREA/.test(a.tagName)){wait=true;return}render()}
document.addEventListener('focusout',()=>setTimeout(()=>{if(wait){wait=false;fresh()}},60));
function render(top){const r=route(),v=$('#view'),key=location.hash,H={map:vMap,x:vMove,now:vNow,log:vLog,fb:vFb,f:vF,set:vSet,scan:vScan}[r],stay=r==='scan'&&U.sc===job&&U.scs===job.state&&v.className==='v-scan';if(!stay){if(shown!==null&&v.children.length)pos[shown]=scrollY;Fig.stop();Fb.close();v.className='v-'+r;v.innerHTML=ready?H():'';if(r==='scan'){U.sc=job;U.scs=job.state}
 scrollTo(0,top===1&&key===shown||key!==shown&&!/^(map|fb|log)$/.test(r)||top===1&&r==='now'?0:pos[key]||0);shown=key}
 const f=v.querySelector('[data-fig]');if(f)Fig.play(f,D.moves[f.dataset.fig].fig);if(r==='f')Fb.open(v,store.file);
 const nw=Object.values(D.feedback).some(f=>f.new),at=r==='log'?'log':/^(fb|f|set|scan)$/.test(r)?'fb':'map';
 $('#tabs').innerHTML=[['map','map','운동'],['fb','an','분석'],['log','log','기록']].map(([h,i,t])=>`<button type="button" data-a="tab:${h}" class="${h===at?'on':''}"${h===at?' aria-current="page"':''}>${I(i)}${t}${h==='fb'&&nw?'<i class="dot" aria-label="새 분석"></i>':''}</button>`).join('');
 const m=$('#mini');m.hidden=!L||r==='now';if(L&&r!=='now'){const s=left(),i=cur();m.innerHTML=`<span><b>${s==null?'운동 중':s>0?'쉬는 중 '+mmss(s):'쉬는 시간 끝'}</b><small>${E((D.moves[i.m]||{}).n)} ${i.s.length}/${i.n}세트</small></span>${I('go')}`}
 const it=v.querySelector('.its .on');if(it)it.parentNode.scrollLeft=it.offsetLeft-it.parentNode.offsetLeft-28;$('#tabs').hidden=r==='now';document.body.className=(r==='now'?'':'tabs')+(m.hidden?'':' mini');sheet();state()}

const P0=()=>Object.entries(D.places).sort((a,b)=>(a[1].o||0)-(b[1].o||0));
function vMap(){const P=P0();if(!P.length)return vLink();
 const R=D.plan.now,td=dayOf(),dy=U.day||(L&&L.day)||td,Y=R&&dy&&R.days[dy],at=i=>i.p||Y.place,nx=Y&&(L&&L.day===dy?{p:cur().p}:Y.items.find(i=>!didToday(i))||Y.items[0]);const pl=D.places[U.place]?U.place:nx&&D.places[at(nx)]?at(nx):P[0][0],M=D.places[pl];
 const n={},ok={};if(Y)Y.items.forEach((i,k)=>{if(at(i)!==pl)return;const w=(M.items||[]).find(q=>(q.mv||[]).includes(i.m));if(w){n[w.id]=n[w.id]?n[w.id]+'·'+(k+1):k+1;const f=didToday(i);ok[w.id]=ok[w.id]===undefined?f:ok[w.id]&&f}});const z=M.view&&!U.whole;
 let h=`<div class="top"><div class="hd"><h1>우리 ${E(M.n)}</h1><div class="seg" role="tablist">${P.map(([id,p])=>B('place:'+id,E(p.n),id===pl?'on':'','role="tab" aria-selected="'+(id===pl)+'"')).join('')}</div></div><div class="mapbox" data-map="${E(pl)}">${GymMap.svg(M,{num:n,done:ok,view:z?M.view:null,px:Math.min(innerWidth,720)-24})}</div><p class="cap"><span>${E(M.note||'')}</span>${M.view?B('whole',z?'전체 보기':'크게 보기'):''}</p></div>`;
 h+='<div class="body">'+news()+(L&&U.hop&&D.places[U.hop]&&D.places[L.place]&&D.moves[cur().m]?`<section class="hop"><h2>${E(D.places[U.hop].n)} 운동을 마쳤어요</h2><p>이제 ${E(D.places[L.place].n)}으로 가요. 첫 운동은 ${E(ya(D.moves[cur().m].n))}.</p>${B('open',I('play')+'도착했어요','btn')}</section>`:'')+today(R,Y,dy,td);
 const by={};for(const i of M.items||[])for(const m of i.mv||[])if(D.moves[m])(by[D.moves[m].part]=by[D.moves[m].part]||new Set()).add(m);
 h+=`<h2>${E(M.n)}에서 할 수 있는 운동</h2>`+Object.keys(PART).filter(p=>by[p]).map(p=>`<div class="pt"><b>${PART[p]}</b><div>${[...by[p]].sort((a,b)=>D.moves[a].o-D.moves[b].o).map(m=>B('move:'+m,E(D.moves[m].n),'chip')).join('')}</div></div>`).join('');
 const no=(M.items||[]).filter(i=>i.ask);if(no.length)h+=`<h2>이름을 확인할 기구</h2><p class="sub">다음에 찍을 때 이름표도 함께 찍어 주면 방법을 넣어 드려요.</p><ul class="ask">${no.map(i=>`<li><b>${E(i.n)}</b> ${E(i.ask)}</li>`).join('')}</ul>`;
 return h+'</div>'}
const didToday=i=>{const t=ymd();return sessions().filter(x=>x.d===t).flatMap(x=>x.items).filter(q=>q.m===i.m).reduce((a,q)=>a+q.s.length,0)>=i.n};
function today(R,Y,dy,td){if(!R)return'<section class="day"><h2>오늘 루틴</h2><p class="sub">루틴은 채팅에서 정하고 있어요. 그동안은 지도에서 기구를 눌러 바로 적을 수 있어요.</p></section>';
 const ds=Object.entries(R.days),pick=`<div class="days">${ds.map(([id,d])=>B('day:'+id,E(d.n),id===dy?'on':'')).join('')}</div>`;
 if(!Y){let nx='';for(let i=1;i<8;i++){const d=new Date();d.setDate(d.getDate()+i);const q=dayOf(d);if(q){nx=(i===1?'내일':WD[d.getDay()]+'요일')+'은 '+ya(R.days[q].n)+'.';break}}return`<section class="day"><h2>오늘은 근력을 쉬어요</h2><p class="sub">${E(nx)} 그래도 하고 싶으면 아래에서 골라요.</p>${pick}</section>`}
 const all=Y.items.every(didToday),st=L&&L.day===dy,sum=Y.items.reduce((a,i)=>a+i.n,0),mn=Math.round(Y.items.reduce((a,i)=>a+i.n*(goal(i.m,dy).rest+45)+60,0)/300)*5,at=i=>i.p||Y.place,pn=p=>E((D.places[p]||{}).n||p),many=new Set(Y.items.map(at)).size>1;let was='';
 return`<section class="day"><h2>${dy===td?'오늘은 ':''}${E(Y.n)}</h2><p class="sub">${many?'집에서 먼저 하고 헬스장으로 가요. ':''}${Y.items.length}가지, ${sum}세트, 약 ${mn}분${Y.why?'. '+E(Y.why):''}</p>${all?`<p class="good">${I('ok')}오늘 할 운동을 다 했어요.</p>`:U.hop&&st?'':B('begin:'+dy,I('play')+(st?'이어서 하기':'운동 시작'),'btn')}
 <ol class="plan">${Y.items.map((i,k)=>{const m=D.moves[i.m];if(!m)return'';const g=goal(i.m,dy),f=didToday(i),hd=many&&at(i)!==was?`<li class="stop">${B('place:'+at(i),I(at(i)==='home'?'home':'map')+pn(at(i)))}</li>`:'';was=at(i);return hd+`<li class="${f?'ok':''}"><button type="button" data-a="move:${E(i.m)}"><i>${f?I('ok'):k+1}</i><span><b>${E(m.n)}</b><small>${goalT(m,g)}${m.u==='kr'?', '+(g.kg==null?'무게 찾기':+g.kg?nk(g.kg)+'kg'+(m.each?'씩':''):'맨몸'):''}</small></span>${g.up?'<em>올리기</em>':''}${I('go')}</button></li>`}).join('')}</ol>${R.note?`<details class="note"><summary>${E(R.n)} 루틴의 규칙</summary><p>${E(R.note)}</p></details>`:''}${pick}</section>`}

/* 처음 켰을 때: 클로드와 잇기 */
const vLink=()=>`<div class="top"><div class="hd"><h1>근력앱</h1></div></div><div class="body"><h1>클로드와 이어 주세요</h1><p class="sub">한 번만 하면 돼요. 이으면 우리 헬스장 지도와 루틴이 들어오고, 영상 분석도 이 앱으로 바로 와요.</p><ol class="how join"><li>아래 단추로 연결 코드를 복사해요.</li><li>근력앱을 이어서 만드는 클로드 채팅에 붙여 넣어 보내요.</li><li>클로드가 넣었다고 하면 여기서 기다려요. 1~2분 안에 저절로 바뀌어요.</li></ol>${B('code','연결 코드 복사','btn',my?'':'disabled')}<p class="code">${my?E(my.code):'코드를 만드는 중이에요'}</p>${B('pull','지금 확인','ghost')}<p class="sub mid" id="seen">${seenT()}</p><p class="sub">연결 코드는 남이 봐도 괜찮아요. 넣어 주는 내용은 이 휴대폰에서만 열려요.</p></div>`;
/* 아직 안 본 분석 */
const news=()=>{const F=Fb.list(D.feedback).filter(f=>f.new);if(!F.length)return'';const f=F[0];return`<section class="hop"><h2>새 분석이 왔어요</h2><p>${E(Fb.name(f,D.moves))}. ${E(f.t)}</p>${B('fb:'+f.id,F.length>1?'첫 번째부터 보기 (모두 '+F.length+'개)':'보기','btn')}</section>`};
const fbs=m=>Fb.list(D.feedback).filter(f=>f.m===m);
function vMove(){const id=location.hash.slice(3),m=D.moves[id];if(!m)return'<div class="body"><p class="sub">불러오는 중이에요</p></div>';const W=where(id),w=W.find(x=>x.p===U.place)||W[0],g=goal(id),h=hist(id),F=fbs(id),c=m.cam||{},off=w&&w.i.off,on=L&&L.items.some(i=>i.m===id);
 let s=`<div class="scene" data-fig="${E(id)}">${Fig.svg(m.fig,0,1.45)}${B('back',I('back'),'rb','aria-label="뒤로"')}</div><div class="body"><h1 class="mv">${E(m.n)}</h1><p class="sub">${E(m.mu)}${w?'. '+E(w.P.n)+' '+E(w.i.n):''}</p>`;
 if(off)s+=`<p class="warn"><b>지금은 못 쓸 수 있어요</b>${E(off)}</p>`;if(m.warn)s+=`<p class="warn"><b>꼭 지켜요</b>${E(m.warn)}</p>`;
 s+=`<div class="goal"><small>이번 목표</small><b>${m.u==='kr'?(g.kg==null?'무게 찾기':+g.kg?nk(g.kg)+'kg'+(m.each?'<i>씩</i>':''):'맨몸'):g.lo?g.v+(m.u==='s'?'<i>초</i>':'<i>회</i>'):'2회 남기기'}</b><span>${goalT(m,g)}<br>세트 사이 ${restT(g.rest)} 쉬기</span><p>${E(g.why)}${g.tip?' '+E(g.tip):''}</p></div>`;
 if(F.length)s+=`<h2>영상 분석</h2><div class="pick">${F.slice(0,5).map(f=>Fb.row(f,D.moves,1)).join('')}</div>`;
 s+=`<h2>방법</h2><ol class="how">${(m.how||[]).map(x=>`<li>${E(x)}</li>`).join('')}</ol>${m.feel?`<p class="feel">${E(m.feel)}</p>`:''}<h2>주의할 점</h2><ul class="care">${(m.care||[]).map(x=>`<li>${E(x)}</li>`).join('')}</ul>`;
 s+=`<h2>촬영 자리</h2>${camT(id,m,w)}`+(SQ.includes(id)?B('scan:'+id,I('an')+'찍은 영상 바로 분석','ghost shot'):'');
 if(h.length)s+=`<h2>지난 기록</h2><ul class="old">${h.slice(0,8).map(x=>`<li><span>${dateT(x.d)}</span><b>${setsT(m,x.s)}</b></li>`).join('')}</ul>`;
 return s+`</div><div class="foot">${B((on?'cur:':'start:')+id,I('play')+(on?'이어서 적기':L?'지금 운동에 더하기':'세트 시작'),'btn')}</div>`}
const inside=(v,s,max)=>Math.round(Math.max(-14,Math.min(max+14-s,v)));
function camT(id,m,w){const c=m.cam||{},q=w&&w.P.cams&&w.P.cams[id];let pic;if(q){const x=(q.x+q.tx)/2,y=(q.y+q.ty)/2,W=Math.max(380,Math.abs(q.x-q.tx)+260,(Math.abs(q.y-q.ty)+240)*1.35);pic=GymMap.svg(w.P,{cam:id,crop:[inside(x-W/2,W,w.P.w),inside(y-W/2.7,W/1.35,w.P.h),Math.round(W),Math.round(W/1.35)]})}else pic=GymMap.plain(c);
 const d=q&&q.d||c.d,hh=q&&q.h||c.h,ld=q?q.land:c.land;
 return`<div class="cambox">${pic}</div><dl class="cam"><div><dt>방향</dt><dd>${E(q&&q.t||c.t)}</dd></div><div><dt>거리</dt><dd>${(d?nk(d):3)+'m'}</dd></div><div><dt>높이</dt><dd>${E(hh)}</dd></div><div><dt>휴대폰</dt><dd>${ld?'가로로':'세로로'}</dd></div></dl>${q&&q.put?`<ul class="put"><li><b>휴대폰</b>${E(q.put)}${q.on==='삼각대'?' (삼각대)':''}</li><li><b>나</b>${E(q.me)}</li></ul>`:w?`<p class="sub">이 운동은 자리를 아직 재지 않아서 방향과 거리만 알려 드려요.</p>`:''}<ul class="care"><li>${E(c.see)}${/까지$/.test(c.see)?'':'까지'} 화면에 다 나오게 해요.</li><li>휴대폰은 세워 두고, 1배 렌즈로 1080p 60fps로 찍어요.</li><li>시작 전과 끝난 뒤에 2초씩 가만히 있고, 자르지 않은 원본을 클로드에게 보내요.</li></ul><p class="sub">${SQ.includes(id)?'이 종목은 앱에서 바로 잴 수 있어요. 클로드에게 보내면 더 꼼꼼히 봐 줘요.':c.an?'자세 분석 도구가 각도와 속도까지 재는 종목이에요.':'이 종목은 도구가 아직 재지 못해서, 클로드가 영상을 눈으로 보고 알려 줘요.'}</p>`}

function vNow(){const i=cur(),m=D.moves[i.m];if(!m)return`<div class="bar">${B('fold',I('down'),'rb','aria-label="접기"')}<b>불러오는 중이에요</b></div>`;const x=inp(),g=goal(i.m,L.day),s=left(),k=i.s.length,all=L.items.every(done),mins=Math.floor((Date.now()-Date.parse(L.at))/60000),fx=(fbs(i.m)[0]||{}).fix||[],mute=(D.me.app||{}).mute;
 let h=`<div class="bar">${B('fold',I('down'),'rb','aria-label="접기"')}<b>${mins<1?'방금 시작':mins+'분째'}</b>${B('mute',I(mute?'mute':'bell'),'rb','aria-label="끝나는 소리 '+(mute?'켜기':'끄기')+'"')}${B('end','끝내기','end')}</div>`;
 if(L.items.length>1)h+=`<div class="its">${L.items.map((q,n)=>B('it:'+n,`${done(q)?I('ok'):''}${E((D.moves[q.m]||{}).n)} <small>${q.s.length}/${q.n}</small>`,(n===L.i?'on':'')+(done(q)?' ok':''))).join('')}</div>`;
 if(s!=null)h+=`<div class="led ${s<=0?'over':''}"><p>${s>0?'쉬는 중':'다음 세트 할 차례예요'}</p><div id="led" data-t="${s>0?mmss(s):'+'+mmss(-s)}">${led(s>0?mmss(s):'+'+mmss(-s))}</div><div class="ledl"><i id="ledb" style="width:${Math.max(0,Math.min(100,s/L.rest.dur*100))}%"></i></div><div class="ledk">${s>0?B('more','30초 더'):''}${B('skip',s>0?'그만 쉬기':'확인')}</div></div>`;
 else if(!all)h+=`<div class="scene sm" data-fig="${E(i.m)}">${Fig.svg(m.fig,0,2.1)}</div>`;
 const a=L.ask&&L.items[L.ask[0]]&&L.items[L.ask[0]].s[L.ask[1]];if(a&&a.left===undefined&&D.moves[L.items[L.ask[0]].m].u!=='s')h+=`<div class="ask1"><p>방금 세트, 몇 번 더 할 수 있었어요?</p><div>${[['0','못 해요'],['1','1번'],['2','2번'],['3','3번'],['4','4번 넘게']].map(([v,t])=>B('left:'+v,t)).join('')}</div></div>`;
 if(all)h+=`<div class="fin"><h1>다 했어요!</h1><p class="sub">${L.items.length}가지, ${setsN(L)}세트를 적었어요. 더 하려면 아래에서 한 세트 더 적어도 돼요.</p>${B('end','운동 끝내기','btn')}</div>`;
 h+=`<div class="body"><div class="now"><h1 class="mv">${E(m.n)}</h1>${B('move:'+i.m,'방법','lnk')}${B('cam:'+i.m,I('cam')+'촬영','lnk cam')}</div>`;
 if(m.warn)h+=`<p class="warn">${E(m.warn)}</p>`;if(fx.length)h+=`<ul class="mind"><b>신경 쓸 것</b>${fx.map(f=>`<li>${E(f.t)}</li>`).join('')}</ul>`;
 const st=(key,v,u,l)=>`<div class="stp">${B('step:'+key+':-1','<span>−</span>','',`aria-label="${l} 줄이기"`)}<label><input id="in-${key}" data-in="${key}" inputmode="decimal" type="text" value="${E(v)}" style="width:${wd(v)}" placeholder="0" autocomplete="off" aria-label="${l}"><span>${u}</span></label>${B('step:'+key+':1','<span>+</span>','',`aria-label="${l} 늘리기"`)}</div>`;
 h+=`<p class="sn"><b>${k+1}번째 세트</b> <span>목표 ${goalT(m,g)}</span></p><div class="inp">${m.u==='kr'?st('kg',x.kg,m.each?'kg씩':'kg','무게'):''}${st('v',x.v,m.u==='s'?'초':m.side?'회씩':'회',m.u==='s'?'시간':'횟수')}</div>${!k?`<p class="sub">${E(g.why)}${g.tip?' '+E(g.tip):''}</p>`:''}`;
 h+=B('log',g.rest&&!(L.items.every(q=>q===i?q.s.length+1>=q.n:done(q)))?'적고 '+restT(g.rest)+' 쉬기':'적기','btn big');
 h+=`<div class="rest"><span>쉬는 시간</span>${[0,60,90,120,180].map(r=>B('rest:'+r,r?restT(r):'끔',g.rest===r?'on':'')).join('')}</div>`;
 if(k)h+=`<ul class="sets">${i.s.map((q,n)=>`<li><button type="button" data-a="edit:${L.id}:${i.m}:${n}"><i>${n+1}</i><b>${setT(m,q)}</b><small>${q.left===undefined?'':q.left>=4?'4번 넘게 남음':q.left+'번 남음'}</small><span>고치기</span></button>${B(`shot:${L.id}:${i.m}:${n}`,I('cam'),'cambtn'+(q.cam?' on':''),`aria-pressed="${!!q.cam}" aria-label="${n+1}세트를 촬영했어요"`)}</li>`).join('')}</ul>${L.items.some(q=>q.s.some(q=>q.cam))?'':'<p class="sub">영상을 찍은 세트는 카메라를 눌러 두세요.</p>'}`;
 const p=hist(i.m)[0];if(p)h+=`<p class="sub">지난번 ${dateT(p.d)}: ${setsT(m,p.s)}</p>`;
 if(U.wl===0&&!(D.me.app||{}).wl)h+=`<p class="tip">이 화면에서는 휴대폰이 저절로 꺼질 수 있어요. 아이폰 설정의 디스플레이 및 밝기에서 자동 잠금을 5분으로 바꿔 두면 편해요. 꺼져도 남은 시간은 맞게 이어져요.${B('wl','알겠어요','lnk')}</p>`;
 return h+`${B('add','다른 운동 더하기','ghost')}</div>`}

const head=(t,x='')=>`<div class="hx"><h1>${t}</h1>${x||B('tab:set',I('set'),'rb','aria-label="설정"')}</div>`;
function vLog(){const S=sessions();let h='<div class="body">'+head('기록');if(!S.length)return h+`<div class="none"><p>아직 기록이 없어요.<br>세트를 적으면 날짜별로 여기에 쌓여요.</p></div></div>`;
 const wk=new Date();wk.setDate(wk.getDate()-6);const a=S.filter(x=>x.d>=ymd(wk)),bk=(D.me.app||{}).bk;h+=`<p class="sub">최근 7일 동안 ${new Set(a.map(x=>x.d)).size}일, ${a.reduce((t,x)=>t+setsN(x),0)}세트 했어요.</p>${S.length>1?B('send:all','최근 4주 기록 모두 복사','lnk out'):''}`+(S.length>4&&!(bk&&Date.now()-bk<30*864e5)?`<p class="tip">기록은 이 휴대폰에만 있어요. ${bk?'마지막 백업이 한 달을 넘었어요.':'한 번 백업해 두면 안전해요.'}${B('tab:set','백업하러 가기','lnk')}</p>`:'');
 return h+S.slice(0,U.more||30).map(x=>{const mn=Math.max(1,Math.round((lastAt(x)-Date.parse(x.at))/60000));return`<section class="ses"><h2>${dateT(x.d)}<small>${E([...new Set(x.items.map(i=>i.p||x.place))].map(p=>(D.places[p]||{}).n).filter(Boolean).join('과 '))}, ${mn}분, ${setsN(x)}세트</small></h2>${x.items.map(i=>{const m=D.moves[i.m]||{n:i.m,u:'kr'};return`<div class="li">${B('move:'+i.m,E(m.n),'nm')}<div>${i.s.map((q,n)=>{const f=fbOf(x.id,i.m,n);const c=B(`edit:${x.id}:${i.m}:${n}`,setT(m,q)+(q.cam&&!f?I('cam'):''),'chip'+(q.cam&&!f?' cam':''));return f?`<span class="pair">${c}${B('fb:'+f,I('an')+'분석','chip an'+(D.feedback[f].new?' new':''))}</span>`:c}).join('')}</div></div>`}).join('')}${Fb.list(D.feedback).filter(f=>f.d===x.d&&!(f.s&&find({id:f.s.l,m:f.m,n:f.s.n}))&&S.find(q=>q.d===x.d)===x).map(f=>`<div class="li"><div>${B('fb:'+f.id,I('an')+E(Fb.name(f,D.moves))+' 분석','chip an'+(f.new?' new':''))}</div></div>`).join('')}${x.memo?`<p class="memo">${E(x.memo)}</p>`:''}${B('send:'+x.id,'클로드에게 보낼 글 복사','lnk out')}</section>`}).join('')+(S.length>(U.more||30)?B('older','더 보기','ghost'):'')+'</div>'}

/* ── 분석 ── */
function vFb(){const F=Fb.list(D.feedback),W=shots(),N=W.filter(s=>s.q.cam===1),li=s=>{const m=D.moves[s.m]||{n:s.m,u:'kr'};return`<li><button type="button" data-a="edit:${s.l}:${s.m}:${s.n}"><b>${E(m.n)} ${s.n+1}세트</b><small>${setT(m,s.q)}, ${s.x.d===ymd()?'오늘':dateT(s.x.d)} ${hm(s.q.at)}</small></button>${SQ.includes(s.m)?B(`scan:${s.m}:${s.l}:${s.n}`,'앱에서 바로 분석','chip an'):''}</li>`};let h='<div class="body">'+head('분석')+(job?`<section class="hop"><h2>${job.state==='run'?'스쿼트를 분석하고 있어요':job.state==='fail'?'분석을 끝내지 못했어요':'분석할 영상이 있어요'}</h2>${B('tab:scan','보기','btn')}</section>`:'');
 if(N.length)h+=`<section class="send"><h2>보낼 영상 ${N.length}개</h2><ol>${N.map(li).join('')}</ol>${B('send:new','보낼 글 복사','btn')}<p class="sub">${E(room())}에 붙이고, 영상을 위 순서대로 함께 보내요.</p></section>`;
 const Z=W.filter(s=>s.q.cam===2);if(Z.length)h+=`<section class="send wait"><h2>기다리는 분석 ${Z.length}개</h2><ol>${Z.map(li).join('')}</ol><div class="two">${B('pull','지금 확인','ghost')}${B('send:old','글 다시 복사','ghost')}</div><p class="sub mid" id="seen">${seenT()}</p></section>`;
 if(!F.length)return h+(W.length||job?'':`<div class="none"><p>세트를 적을 때 카메라를 눌러 두면<br>여기에서 보낼 글이 만들어져요.<br><br>클로드가 분석을 마치면<br>이 앱에 바로 떠요.</p></div>`)+'</div>';
 let was='';return h+F.slice(0,U.moreF||40).map(f=>{const d=f.d!==was?`${was?'</div>':''}<h2 class="dh">${f.d===ymd()?'오늘':dateT(f.d)}</h2><div class="pick">`:'';was=f.d;return d+Fb.row(f,D.moves)}).join('')+'</div>'+(F.length>(U.moreF||40)?B('olderF','더 보기','ghost'):'')+'</div>'}
function vF(){const id=location.hash.slice(3),f=D.feedback[id];return Fb.page({id,...f},D.moves,{B,I,dateT,setT,prev:fbs(f.m).find(q=>q.id!==id&&(q.at||q.d)<(f.at||f.d))})}

/* ── 설정 ── */
function vSet(){const c=D.me.app||{},n=sessions().length,F=Object.keys(D.feedback).length;return`<div class="bar">${B('tab:'+(U.from2||'fb'),I('back'),'rb','aria-label="뒤로"')}<b>설정</b></div><div class="body"><h2>클로드와 이어짐</h2><p class="sub">${P0().length?'이어져 있어요. 앱을 열 때마다 새로 온 것을 확인해요.':'아직 받은 것이 없어요. 연결 코드를 클로드에게 보내 주세요.'}</p><div class="two">${B('pull','지금 확인','ghost')}${B('code','연결 코드 복사','ghost',my?'':'disabled')}</div><p class="sub mid" id="seen">${seenT()}</p>
 <h2>백업</h2><p class="sub">기록 ${n}번, 분석 ${F}개와 루틴을 파일 하나로 저장해요. 기록은 이 휴대폰에만 있어서, 앱을 지우면 함께 사라져요.${c.bk?' 마지막 백업은 '+dateT(ymd(new Date(c.bk)))+'이에요.':''}</p><div class="two">${B('bk','백업 저장','ghost')}${B('ld','백업 가져오기','ghost')}</div>
 <h2>스쿼트 바로 분석</h2><p class="sub">고블릿과 맨몸 스쿼트는 영상을 앱에서 골라 바로 잴 수 있어요. 처음 한 번 45MB를 받아요.</p><div class="two"><label class="f">키(cm)<input id="set-h" inputmode="numeric" value="${E(c.h||'')}" placeholder="예: 170"></label>${B('ready',c.got?'받아 두었어요':'미리 받아 두기','ghost',c.got?'disabled':'')}</div>
 <h2>쉬는 시간이 끝나는 소리</h2><p class="sub">무음 스위치를 켜 두면 울리지 않아요.</p>${B('mute',c.mute?'소리 켜기':'소리 끄기','ghost')}<p class="sub mid ver">근력앱 ${V}</p></div>`}

/* ── 아래에서 올라오는 창 ── */
function sheet(){const el=$('#sheet'),s=U.sheet;if(s&&!U.undo)$('#toast').hidden=true;document.documentElement.classList.remove('lock');if(!s){el.hidden=true;el.innerHTML='';return}let h='';
 if(s.k==='item'){const i=s.i;h=`<h2>${E(i.n)}</h2>${i.off?`<p class="warn"><b>지금은 못 쓸 수 있어요</b>${E(i.off)}</p>`:''}${i.ask?`<p class="sub">${E(i.ask)} 이름표를 찍어 보내 주면 방법을 넣어 드려요.</p>`:''}${i.t?`<p class="sub">${E(i.t)}</p>`:''}<div class="pick">${(i.mv||[]).filter(m=>D.moves[m]).map(id=>{const m=D.moves[id],q=hist(id)[0];return`<button type="button" data-a="move:${E(id)}"><span><b>${E(m.n)}</b><small>${q?'지난번 '+setsT(m,q.s):E(m.mu)}</small></span>${I('go')}</button>`}).join('')}</div>`}
 else if(s.k==='edit'){const x=find(s),m=D.moves[s.m]||{u:'kr'};if(!x){U.sheet=null;return sheet()}h=`<h2>${E(m.n)} ${s.n+1}세트 고치기</h2><div class="inp">${m.u==='kr'?`<label class="f">무게(kg)<input id="ed-kg" inputmode="decimal" value="${E(x.kg??'')}"></label>`:''}<label class="f">${m.u==='s'?'시간(초)':'횟수'}<input id="ed-v" inputmode="numeric" value="${E(m.u==='s'?x.sec:x.r)}"></label></div>${B(`shot:${s.id}:${s.m}:${s.n}`,I('cam')+(x.cam?'촬영한 세트예요':'이 세트를 촬영했어요'),'ghost shot'+(x.cam?' on':''),`aria-pressed="${!!x.cam}"`)}${SQ.includes(s.m)&&!fbOf(s.id,s.m,s.n)?B(`scan:${s.m}:${s.id}:${s.n}`,I('an')+'영상 골라 바로 분석','ghost shot'):''}${B('esave','저장','btn')}${B('edel','이 세트 지우기','ghost red')}`}
 else if(s.k==='text')h=`<h2>글을 길게 눌러 복사해 주세요</h2><label class="f"><textarea rows="9" readonly>${E(s.t)}</textarea></label>`;
 else if(s.k==='bk')h=`<h2>백업 파일을 만들었어요</h2>${B('bk','파일 저장하기','btn')}`;
 else if(s.k==='pic')h=`<img class="big1" src="${s.src}" alt=""><p class="sub mid">${E(s.c)}</p>`;
 else if(s.k==='del')h=`<h2>이 분석을 지울까요?</h2><p class="sub">지우면 되돌릴 수 없어요.</p>${B('fdel2:'+s.id,'지우기','ghost red')}`;
 else if(s.k==='end'){h=`<h2>운동을 끝낼까요?</h2><p class="sub">${setsN(L)}세트를 적었어요. ${L.items.every(done)?'':'아직 남은 세트가 있어요. 적은 것만 저장돼요.'}</p><label class="f">오늘 느낌이나 아팠던 곳(안 적어도 돼요)<textarea id="memo" rows="3">${E(L.memo)}</textarea></label>${B('fin','끝내기','btn')}${B('close','계속하기','ghost')}`}
 else if(s.k==='zero')h=`<h2>적은 세트가 없어요</h2>${B('drop','기록 없이 끝내기','btn')}${B('close','계속하기','ghost')}`;
 else if(s.k==='add'){const p=D.places[L.place]||{},a=[...new Set((p.items||[]).flatMap(i=>i.mv||[]))].filter(m=>D.moves[m]&&!L.items.some(i=>i.m===m));h=`<h2>더할 운동</h2><div class="chips">${a.map(m=>B('start:'+m,E(D.moves[m].n),'chip')).join('')}</div>`}
 else if(s.k==='cam'){const w=where(s.m);h=`<h2>${E(D.moves[s.m].n)} 촬영 자리</h2>${camT(s.m,D.moves[s.m],w.find(x=>x.p===L?.place)||w[0])}`}
 el.innerHTML=`<div class="bg" data-a="close"></div><div class="pan" role="dialog" aria-modal="true">${h}${/^(end|zero)$/.test(s.k)?'':B('close','닫기','x')}</div>`;el.hidden=false;document.documentElement.classList.add('lock')}
const find=s=>{const x=L&&L.id===s.id?L:D.logs[s.id],i=x&&x.items.find(i=>i.m===s.m);return i&&i.s[s.n]};
function change(s,f,soft){if(L&&L.id===s.id){const i=L.items.find(i=>i.m===s.m);f(i.s);if(L.ask&&!soft)L.ask=null;put()}else{const x=JSON.parse(JSON.stringify(D.logs[s.id])),i=x.items.find(i=>i.m===s.m);f(i.s);x.items=x.items.filter(i=>i.s.length);save('logs/'+s.id,x.items.length?x:null)}}
let tt=0;function toast(t,act){const el=$('#toast');el.innerHTML=`<span>${E(t)}</span>${act?B('undo','되돌리기'):''}`;U.undo=act;el.hidden=false;clearTimeout(tt);tt=setTimeout(()=>{el.hidden=true},act?7000:2600)}
const say=t=>{if(t)toast(t);state()},cfg=o=>save('me/app',{...(D.me.app||{}),...o});

/* ── 누르기 ── */
const A={
 tab:h=>{if(h==='set')U.from2=route()==='log'?'log':'fb';go(h==='map'?(U.place||'map'):h)},place:p=>{U.place=p;pos[location.hash]=0;shown=null;render()},whole:()=>{U.whole=!U.whole;render()},day:d=>{U.day=d;U.place=null;render()},
 move:m=>go('x-'+m),back:()=>go(L&&U.from==='now'?'now':'map'),begin:d=>beginDay(d),
 start:m=>{const w=where(m),dy=U.day||dayOf(),Y=D.plan.now&&D.plan.now.days[dy];if(!L&&Y&&Y.items.some(i=>i.m===m))return beginDay(dy,m);begin((w.find(x=>x.p===U.place)||w[0]||{}).p||U.place,null,[m])},cur:m=>{L.i=L.items.findIndex(i=>i.m===m);go('now')},open:()=>{U.hop=null;go('now')},fold:()=>go('map'),
 it:n=>{L.i=+n;put();render()},log,more:()=>{L.rest.end+=3e4;L.rest.dur+=30;put();render()},skip:()=>{L.rest=null;put();render()},
 left:v=>{const[a,b]=L.ask;L.items[a].s[b].left=+v;L.ask=null;put();render()},rest:s=>{const i=cur();cfg({rest:{...((D.me.app||{}).rest||{}),[i.m]:+s}});if(L.rest&&+s){L.rest.end+=(+s-L.rest.dur)*1000;L.rest.dur=+s;put()}render()},
 step:(k,d)=>{const m=D.moves[cur().m],x=inp(),st=k==='kg'?(m.inc||2.5):m.u==='s'?5:1;x[k]=num(x[k])?Math.max(0,+(+x[k]+d*st).toFixed(2)):Math.max(0,+(m.start||10));const el=$('#in-'+k);el.value=x[k];el.style.width=wd(x[k])},
 mute:()=>{const q=!(D.me.app||{}).mute;cfg({mute:q});if(!q){sound();beep()}toast(q?'끝나는 소리를 껐어요':'끝나는 소리를 켰어요');render()},wl:()=>{cfg({wl:1});render()},
 add:()=>{U.sheet={k:'add'};sheet()},cam:m=>{U.sheet={k:'cam',m};sheet()},end:()=>{U.sheet={k:setsN(L)?'end':'zero'};sheet()},close:()=>{U.sheet=null;sheet()},
 fin:()=>{L.memo=$('#memo').value.trim().slice(0,1000);L.end=new Date().toISOString();L.rest=null;delete L.ask;const n=setsN(L);put();L=null;keep('gym-live',null);U.inp={};U.day=null;wake(false);go(shots().some(s=>s.q.cam===1)?'fb':'log');toast(n+'세트를 저장했어요')},drop:()=>{L=null;keep('gym-live',null);U.inp={};wake(false);go('map')},
 edit:(id,m,n)=>{U.sheet={k:'edit',id,m,n:+n};sheet()},
 esave:()=>{const s=U.sheet,m=D.moves[s.m]||{u:'kr'},v=+$('#ed-v').value,k=$('#ed-kg'),kg=k?+k.value.replace(',','.')||0:0;if(!(v>0)||v%1||v>1200||kg>400||kg<0){toast('숫자를 확인해 주세요');return}change(s,S=>{Object.assign(S[s.n],m.u==='kr'?{kg,r:v}:m.u==='s'?{sec:v}:{r:v})});U.sheet=null;render();toast('고쳤어요')},
 edel:()=>{const s=U.sheet,b=JSON.stringify(L&&L.id===s.id?L:D.logs[s.id]);change(s,S=>S.splice(s.n,1));U.sheet=null;render();toast('세트를 지웠어요',()=>{const x=JSON.parse(b);if(L&&L.id===s.id){L=x;put()}else save('logs/'+s.id,x);render()})},
 undo:()=>{const f=U.undo;$('#toast').hidden=true;f&&f()},older:()=>{U.more=(U.more||30)+30;render()},olderF:()=>{U.moreF=(U.moreF||40)+40;render()},
 shot:(id,m,n)=>{const s={id,m,n:+n},q=find(s);if(!q)return;const on=!q.cam;change(s,S=>{if(on)S[s.n].cam=1;else delete S[s.n].cam},1);if(U.sheet)U.sheet=null;render();toast(on?'촬영한 세트로 표시했어요':'촬영 표시를 뺐어요')},
 code:()=>my&&copy('근력앱 연결 코드예요. GitHub happysmin06-web/form 저장소의 CLAUDE.md대로 이어 주세요.\n'+my.code,'복사했어요. '+room()+'에 붙여 넣어 주세요'),pull:()=>{const w=$('#seen');if(w)w.textContent='확인하는 중이에요';sync(1)},
 send:async w=>{const N=w==='new'||w==='old'?shots().filter(s=>s.q.cam===(w==='new'?1:2)):shots().filter(s=>s.l===w),X=w==='new'||w==='old'?[...new Set(N.map(s=>s.l))].map(l=>sessions().find(x=>x.id===l)):w==='all'?sessions().filter(x=>Date.now()-Date.parse(x.at)<28*864e5).reverse():[sessions().find(x=>x.id===w)];if(!X.length||!X[0])return;const ok=await copy(letter(N,X),'복사했어요. '+room()+(N.length?'에 붙이고 영상을 함께 보내요':'에 붙여 넣어 주세요'));if(w==='new'){for(const s of N)change({id:s.l,m:s.m,n:s.n},S=>{S[s.n].cam=2},1);if(ok)render()}},
 fb:id=>{U.fromF=location.hash.slice(1);if(D.feedback[id]&&D.feedback[id].new){const{new:_,...f}=D.feedback[id];save('feedback/'+id,f)}go('f-'+id)},pic:i=>{const g=document.querySelectorAll('.shots img')[+i];if(g&&g.src){U.sheet={k:'pic',src:g.src,c:g.alt};sheet()}},fback:()=>go(U.fromF&&!U.fromF.startsWith('f-')?U.fromF:'fb'),fdel:id=>{U.sheet={k:'del',id};sheet()},fdel2:id=>{const f=D.feedback[id];store.drop([...(f.pics||[]).map(p=>p.f),id+'/film']).catch(()=>{});save('feedback/'+id,null);U.sheet=null;A.fback();toast('지웠어요')},
 bk:async()=>{try{const f=U.file||new File([await store.pack()],'근력앱 백업 '+ymd()+'.json',{type:'application/json'});U.file=null;if(navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]})}catch(e){if(e.name!=='NotAllowedError')throw e;U.file=f;U.sheet={k:'bk'};return sheet()}}else{const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)}U.sheet=null;cfg({bk:Date.now()});render()}catch(e){if(e.name!=='AbortError')toast('백업을 만들지 못했어요')}},ld:()=>{const i=$('#load');i.value='';i.click()},
 scan:(m,l,n)=>{U.pick={k:'scan',m,s:l?{l,n:+n}:null};U.sheet=null;const i=$('#film');i.value='';i.click();sheet()},sset:(l,n)=>{job.s=l?{l,n:+n}:null;U.scs=null;const h=$('#sc-h').value;render();$('#sc-h').value=h},srun:()=>{const h=+$('#sc-h').value;if(!(h>=120&&h<=220)){toast('키를 확인해 주세요');return}cfg({h});job.state='run';render(1);work(job)},sdrop:()=>{job=null;go('fb')},sstop:()=>{job.stop.aborted=true;job.say='멈추는 중이에요';const t=$('#sc-t');if(t)t.textContent=job.say},
 film:id=>{if(U.film&&U.film.id===id)return film(id,U.film.file);U.pick={k:'film',id};const i=$('#film');i.value='';i.click()},ready:async()=>{const b=$('[data-a=ready]');b.disabled=true;try{Scan??=await import('./scan.js');await Scan.ready(p=>{b.textContent=`받는 중 ${Math.round(p*100)}%`});cfg({got:1});b.textContent='받아 두었어요'}catch(e){console.warn(e);b.disabled=false;b.textContent='다시 받기';toast('받지 못했어요. 인터넷 연결을 봐 주세요.')}},
 here:()=>{try{sessionStorage.setItem('here','1')}catch(e){}boot()}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b){const[a,...r]=b.dataset.a.split(':');if(a==='move')U.from=route();A[a]&&A[a](...r);return}
 const m=e.target.closest('.mapbox');if(m&&m.dataset.map){const P=D.places[m.dataset.map],i=GymMap.hit(m.querySelector('svg'),P,e);if(i)tap(i)}});
function tap(i){const v=(i.mv||[]).filter(m=>D.moves[m]);if(v.length===1&&!i.off){U.from='map';go('x-'+v[0])}else{U.sheet={k:'item',i};sheet()}}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&U.sheet)A.close();if(e.key!=='Enter'&&e.key!==' ')return;const g=e.target.closest&&e.target.closest('[data-item]');if(g){e.preventDefault();const P=D.places[g.closest('.mapbox').dataset.map];tap(P.items.find(i=>i.id===g.dataset.item))}else if(e.target.dataset&&e.target.dataset.in&&e.key==='Enter')e.target.blur()});
document.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.in;if(k&&L){inp()[k]=e.target.value.replace(',','.').replace(/[^\d.]/g,'');e.target.style.width=wd(e.target.value)}});
document.addEventListener('change',e=>{if(e.target.id==='set-h'){const h=+e.target.value;if(h>=120&&h<=220||!e.target.value)cfg({h:h||undefined});else toast('키를 확인해 주세요')}});
$('#film').addEventListener('change',e=>{const f=e.target.files&&e.target.files[0],k=U.pick;if(!f||!k)return;k.k==='film'?film(k.id,f):scan(f,k.m,k.s)});
document.addEventListener('focusin',e=>{if(e.target.dataset&&e.target.dataset.in)e.target.select()});
addEventListener('hashchange',()=>render());

$('#load').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];if(!f)return;try{const t=await f.text(),n=await store.unpack(t,true);if(n===null)throw 0;if(!n)return toast('새로 가져올 것이 없어요');await store.unpack(t);for(const[p,x]of Object.entries(await store.all()))lay(p,x);render();toast(n+'개를 가져왔어요')}catch(e){toast('근력앱의 백업 파일이 아니에요')}});

/* ── 새 판: 운동 중이 아니고 쉬고 있을 때만 바꿔 연다 ── */
let stale=false;const turn=()=>{if(stale&&!L&&!job&&!U.sheet&&/^(map|log|fb)$/.test(route())&&!/INPUT|TEXTAREA/.test((document.activeElement||{}).tagName))location.reload()};
if('serviceWorker'in navigator&&(location.hostname!=='localhost'||location.search.includes('sw'))){const had=!!navigator.serviceWorker.controller;navigator.serviceWorker.register('sw.js').then(r=>document.addEventListener('visibilitychange',()=>{if(!document.hidden){r.update().catch(()=>{});turn()}})).catch(()=>{});navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had){stale=true;turn()}})}

/* 사파리에서 열면 홈 화면에 넣는 법부터: 홈 화면 앱은 저장소가 따로라서, 그 안에서 이어야 한다 */
const vInstall=()=>`<div class="top inst"><img src="icons/g-180.png" width="92" height="92" alt=""><h1>홈 화면에 넣어 주세요</h1></div><div class="body"><p class="sub">홈 화면 아이콘으로 열면 앱처럼 쓸 수 있어요. 기록도 그 안에 저장돼요.</p><ol class="how join"><li>사파리에서 <b>공유</b> 단추를 눌러요.</li><li><b>홈 화면에 추가</b>를 눌러요.</li><li>홈 화면의 <b>근력앱</b> 아이콘으로 열어요.</li></ol>${B('here','이 브라우저에서 그냥 쓰기','ghost')}</div>`;
function boot(){let here=false;try{here=sessionStorage.getItem('here')==='1'}catch(e){}if(!solo&&!here&&/iPhone|iPad|iPod/.test(navigator.userAgent)){$('#view').innerHTML=vInstall();$('#tabs').hidden=true;return}render();load()}
if(solo)document.documentElement.classList.add('sa');boot();
