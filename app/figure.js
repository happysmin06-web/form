/* 움직이는 자세 그림.
   한 동작을 '처음(a)'과 '끝(b)' 두 자세로 적으면, 그 사이를 이어 움직인다. 팔다리 길이는 늘 같다.
   단위: 서 있는 키가 약 100. x는 오른쪽, y는 위쪽, 바닥이 0. 옆모습은 오른쪽을 본다.
   자세 하나:  h 골반 [x,y] · t 상체 기울기(앞으로 +, 도) · g 손 [x,y] · f 발목 [x,y]
              g2·f2 반대쪽 손발 · el·kn 팔꿈치·무릎을 직접 놓을 때 · toe 발끝 방향(도) · hold 손을 몸에 붙임 [상체 방향, 앞쪽]
   앞모습(v:'f')은 손발 x를 가운데에서 떨어진 거리로 적고 좌우를 뒤집어 그린다.
   소품 p: pad 등받이·깔판, post 기둥, box 상자, stack 추, cable 줄, ring 원판, db 덤벨, db1 세워 든 덤벨, bar 가로 바, roll 발목 롤러, sled 발판 */
export const Fig=(()=>{
 const L={sh:23,th:24,to:29,ua:16,fa:15},R2D=180/Math.PI;
 const f1=n=>n.toFixed(1),mix=(a,b,t)=>a+(b-a)*t;
 const mix2=(a,b,t)=>a&&b?a.map((v,i)=>mix(v,b[i],t)):a||b;
 /* a에서 c까지 두 마디로 잇는 가운데 관절. s=1이면 가는 방향의 왼쪽으로 굽힌다. 닿지 않으면 끝을 당겨 온다 */
 function ik(a,c,l1,l2,s){const dx=c[0]-a[0],dy=c[1]-a[1],d=Math.hypot(dx,dy)||1e-6,m=Math.max(Math.abs(l1-l2)+.01,Math.min(d,l1+l2-.01)),x=(l1*l1-l2*l2+m*m)/(2*m),h=Math.sqrt(Math.max(0,l1*l1-x*x)),ux=dx/d,uy=dy/d;
  return{j:[a[0]+ux*x-uy*h*s,a[1]+uy*x+ux*h*s],c:[a[0]+ux*m,a[1]+uy*m]}}
 /* 굵기가 다른 두 원을 잇는 마디 */
 function cap(p,q,r1,r2){const a=Math.atan2(q[1]-p[1],q[0]-p[0]),d=Math.hypot(q[0]-p[0],q[1]-p[1]),k=Math.acos(Math.max(-1,Math.min(1,(r1-r2)/(d||1)))),
  P=(c,r,t)=>f1(c[0]+r*Math.cos(t))+' '+f1(-(c[1]+r*Math.sin(t)));
  return`M${P(p,r1,a+k)}A${r1} ${r1} 0 ${k<Math.PI/2?1:0} 0 ${P(p,r1,a-k)}L${P(q,r2,a-k)}A${r2} ${r2} 0 ${k>Math.PI/2?1:0} 0 ${P(q,r2,a+k)}Z`}
 function pose(F,t){const A=F.a,B={...A,...F.b},o={};for(const k of['h','g','f','g2','f2','el','kn','hold'])o[k]=mix2(A[k],B[k],t);o.t=mix(A.t||0,B.t||0,t);o.toe=mix(A.toe||0,B.toe||0,t);o.toe2=mix(A.toe2??A.toe??0,B.toe2??B.toe??0,t);return o}
 function side(F,o){const a=o.t/R2D,u=[Math.sin(a),Math.cos(a)],n=[Math.cos(a),-Math.sin(a)],S=[o.h[0]+u[0]*L.to,o.h[1]+u[1]*L.to],E=F.e||-1,K=F.k||1;
  const g=o.hold?[S[0]+u[0]*o.hold[0]+n[0]*o.hold[1],S[1]+u[1]*o.hold[0]+n[1]*o.hold[1]]:o.g,ha=(o.t*(F.nod??.8))/R2D;
  const arm=(q,s)=>{const r=ik(S,q,L.ua,L.fa,s);return{e:r.j,g:r.c}},leg=q=>{const r=ik(o.h,q,L.th,L.sh,K);return{k:r.j,f:r.c}};
  const n1=arm(g,E),n2=arm(o.g2||[g[0]+(F.off??2.5),g[1]+1],F.e2||E),l1=leg(o.f),l2=leg(o.f2||[o.f[0]+(F.offl??3),o.f[1]]);
  return{S,H:o.h,hd:[S[0]+Math.sin(ha)*12+n[0]*1.5,S[1]+Math.cos(ha)*12+n[1]*1.5],n1,n2,l1,l2,toe:o.toe,toe2:o.toe2}}
 function front(F,o){const c=o.h[0],sy=o.h[1]+L.to,E=F.e||-1,one=s=>{const m=q=>[c+s*q[0],q[1]],S=[c+9,sy],H=[c+5,o.h[1]],flip=q=>[c+s*(q[0]-c),q[1]];
   const r=o.el?null:ik(S,[c+o.g[0],o.g[1]],L.ua,L.fa,E),q=o.kn?null:ik(H,[c+o.f[0],o.f[1]],L.th,L.sh,-1);
   return{S:flip(S),H:flip(H),e:o.el?m(o.el):flip(r.j),g:o.el?m(o.g):flip(r.c),k:o.kn?m(o.kn):flip(q.j),f:o.kn?m(o.f):flip(q.c)}};
  return{front:1,c,sy,hy:o.h[1],hd:[c,sy+12.5],R:one(1),L:one(-1)}}
 /* 그림 한 장을 이루는 마디들: [경로, 종류] */
 function parts(F,t){const o=pose(F,t),hot=F.hot||[],c=(k,far)=>(hot.includes(k)&&!far?'hot':'bd')+(far?' far':'');
  if(F.v==='f'){const J=front(F,o),P=[];
   for(const s of[J.L,J.R]){P.push([cap(s.H,s.k,6,4.6),c('th')],[cap(s.k,s.f,4.4,3),c('sh')],[cap([s.f[0],s.f[1]-1],[s.f[0]+(s===J.R?1.5:-1.5),s.f[1]-2],3,2.4),c('ft')])}
   P.push([`M${f1(J.c-10)} ${f1(-J.sy-3)}Q${f1(J.c)} ${f1(-J.sy-6)} ${f1(J.c+10)} ${f1(-J.sy-3)}L${f1(J.c+8)} ${f1(-J.hy-9)}Q${f1(J.c+9)} ${f1(-J.hy+4)} ${f1(J.c+8)} ${f1(-J.hy+5)}H${f1(J.c-8)}Q${f1(J.c-9)} ${f1(-J.hy+4)} ${f1(J.c-8)} ${f1(-J.hy-9)}Z`,c('to')],[cap([J.c,J.sy],[J.c,J.sy+8],3.2,3),'bd']);
   for(const s of[J.L,J.R])P.push([cap(s.S,s.e,4.6,3.6),c('ua')],[cap(s.e,s.g,3.6,2.7),c('fa')]);
   return{P,hd:J.hd,J,G:[J.L.g,J.R.g],A:[J.L.f,J.R.f]}}
  const J=side(F,o),foot=(q,d)=>{const a=d/R2D;return cap([q[0]-1.5*Math.cos(a),q[1]-1.4-1.5*Math.sin(a)],[q[0]+8*Math.cos(a),q[1]-2+8*Math.sin(a)],2.8,1.9)},P=[];
  P.push([cap(J.S,J.n2.e,4.4,3.5),c('ua',1)],[cap(J.n2.e,J.n2.g,3.5,2.6),c('fa',1)],[cap(J.H,J.l2.k,6.6,4.8),c('th',1)],[cap(J.l2.k,J.l2.f,4.6,3),c('sh',1)],[foot(J.l2.f,J.toe2),'bd far']);
  P.push([cap(J.H,J.S,6.8,7.2),c('to')],[cap(J.S,[(J.S[0]+J.hd[0])/2,(J.S[1]+J.hd[1])/2],3.8,3.2),'bd'],[cap(J.H,J.l1.k,7,5),c('th')],[cap(J.l1.k,J.l1.f,4.8,3.1),c('sh')],[foot(J.l1.f,J.toe),'bd'],['', 'mid'],[cap(J.S,J.n1.e,4.7,3.7),c('ua')],[cap(J.n1.e,J.n1.g,3.7,2.7),c('fa')]);
  return{P,hd:J.hd,J,G:[J.n2.g,J.n1.g],A:[J.l2.f,J.l1.f]}}
 const ln=(x1,y1,x2,y2,c,w)=>`<line x1="${f1(x1)}" y1="${f1(-y1)}" x2="${f1(x2)}" y2="${f1(-y2)}" class="${c}"${w?` stroke-width="${w}"`:''}/>`;
 const rc=(x,y,w,h,c,r,rot)=>`<rect x="${f1(x-w/2)}" y="${f1(-y-h/2)}" width="${w}" height="${h}" rx="${r}" class="${c}"${rot?` transform="rotate(${rot} ${f1(x)} ${f1(-y)})"`:''}/>`;
 /* 뒤에 놓인 것과 손에 든 것 */
 function back(F,m){let s='';for(const q of F.p||[]){const[k,x,y,w,h,r]=q;
   if(k==='pad')s+=rc(x,y,w,h,'pd',2.4,r);else if(k==='post')s+=ln(x,y,w,h,'st',r||3);else if(k==='box')s+=rc(x,y,w,h,'bx',1.5);else if(k==='stack'){s+=rc(x,y,w,h,'sk',1);for(let i=1;i<6;i++)s+=ln(x-w/2+1,y-h/2+h*i/6,x+w/2-1,y-h/2+h*i/6,'sl')}
   else if(k==='cable'){const g=F.v==='f'?[(m.G[0][0]+m.G[1][0])/2,m.G[0][1]]:m.G[1];s+=ln(x,y,g[0],g[1],'cb')+`<circle cx="${x}" cy="${-y}" r="2.6" class="st0"/>`}}return s}
 function hand(F,m){let s='';const G=m.G,g=G[1];for(const q of F.p||[]){const k=q[0];
   if(k==='ring')s+=`<circle cx="${f1(g[0])}" cy="${f1(-g[1])}" r="${q[1]||12.5}" class="pl"/><circle cx="${f1(g[0])}" cy="${f1(-g[1])}" r="2.6" class="st0"/>`;
   else if(k==='db')for(const h of F.v==='f'?G:[g])s+=F.v==='f'?rc(h[0],h[1],13,2,'st0',1)+rc(h[0]-5.5,h[1],4,7.4,'pd',1.2)+rc(h[0]+5.5,h[1],4,7.4,'pd',1.2):`<circle cx="${f1(h[0])}" cy="${f1(-h[1])}" r="4.4" class="pd"/><circle cx="${f1(h[0])}" cy="${f1(-h[1])}" r="1.4" class="st0"/>`;
   else if(k==='db1')s+=rc(g[0]+1.5,g[1]-1,3,10,'st0',1)+rc(g[0]+1.5,g[1]+4,8.5,5,'pd',1.4)+rc(g[0]+1.5,g[1]-7,8.5,5,'pd',1.4);
   else if(k==='bar'){const c=(G[0][0]+G[1][0])/2;s+=ln(c-q[1],g[1],c+q[1],g[1],'br',2)+(q[2]?rc(c-q[1]+4,g[1],4,q[2],'pl2',1)+rc(c+q[1]-4,g[1],4,q[2],'pl2',1):'')}
   else if(k==='sled'){const f=m.A[1],a=pose(F,0).toe/R2D,d=[Math.cos(a),Math.sin(a)],n=[d[1],-d[0]];s+=ln(f[0]+n[0]*5-d[0]*8,f[1]+n[1]*5-d[1]*8,f[0]+n[0]*5+d[0]*17,f[1]+n[1]*5+d[1]*17,'st',4)}
   else if(k==='roll')for(const a of F.v==='f'?m.A:[m.A[1]])s+=`<circle cx="${f1(a[0]+(q[1]??4.6))}" cy="${f1(-a[1]-(q[2]??2.5))}" r="3.6" class="pd"/>`}return s}
 function inner(F,t){const m=parts(F,t);let s=back(F,m);const hd=`<g class="bd" transform="rotate(${F.v==='f'?0:f1((pose(F,t).t)*(F.nod??.8))} ${f1(m.hd[0])} ${f1(-m.hd[1])})"><ellipse cx="${f1(m.hd[0])}" cy="${f1(-m.hd[1])}" rx="5.8" ry="6.8"/>${F.v==='f'?'':`<circle cx="${f1(m.hd[0]+5.6)}" cy="${f1(-m.hd[1]+.8)}" r="1.5"/>`}</g>`;
  s+=m.P.map(([d,c])=>c==='mid'?hd:`<path d="${d}" class="${c}"/>`).join('');if(F.v==='f')s+=hd;return s+hand(F,m)}
 /* 두 자세와 소품이 다 들어가는 틀. ratio는 가로÷세로 */
 function box(F,ratio){let x0=1e9,x1=-1e9,y1=-1e9;const add=(x,y,r=6)=>{x0=Math.min(x0,x-r);x1=Math.max(x1,x+r);y1=Math.max(y1,y+r)};
  for(const t of[0,1]){const m=parts(F,t);add(...m.hd,8);m.G.forEach(g=>add(...g,(F.p||[]).some(q=>q[0]==='ring')?13:5));m.A.forEach(g=>add(...g,9));if(m.J.H)add(...m.J.H,8)}
  for(const q of F.p||[])if(q[0]==='pad'||q[0]==='box'||q[0]==='stack')add(q[1],q[2]+q[4]/2,q[3]/2);else if(q[0]==='post'){add(q[1],q[2],3);add(q[3],q[4],3)}else if(q[0]==='cable')add(q[1],q[2],4);
  const y0=-9;let w=x1-x0+8,h=y1-y0+4;if(w/h<ratio)w=h*ratio;else h=w/ratio;const cx=(x0+x1)/2;return[cx-w/2,-(y0+h),w,h]}
 function svg(F,t,ratio){const b=box(F,ratio);return`<svg class="fig" viewBox="${b.map(f1).join(' ')}" aria-hidden="true"><rect x="${f1(b[0])}" y="0" width="${f1(b[2])}" height="20" class="fl"/><g class="mv">${inner(F,t)}</g></svg>`}
 /* 되풀이해서 움직이기. tm: [가는 시간, 멈춤, 오는 시간, 멈춤] 초 */
 let raf=0;
 function play(el,F){stop();const g=el&&el.querySelector('.mv');if(!g)return;if(matchMedia('(prefers-reduced-motion: reduce)').matches){g.innerHTML=inner(F,1);return}
  const T=F.tm||[2,.5,1.2,.7],sum=T.reduce((a,b)=>a+b),ease=x=>x<.5?2*x*x:1-(-2*x+2)**2/2,t0=performance.now();let last=0;
  const step=now=>{if(!g.isConnected)return;raf=requestAnimationFrame(step);if(now-last<32)return;last=now;let s=((now-t0)/1000)%sum;const v=s<T[0]?ease(s/T[0]):(s-=T[0])<T[1]?1:(s-=T[1])<T[2]?1-ease(s/T[2]):0;g.innerHTML=inner(F,v)};raf=requestAnimationFrame(step)}
 function stop(){cancelAnimationFrame(raf)}
 return{svg,play,stop,inner,box}})();
