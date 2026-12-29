/* 위에서 내려다본 지도. 장소 문서(places/이름) 하나를 그대로 그린다. 단위는 cm, 왼쪽 위가 0.
   장소: n 이름 · w·h 크기 · view 처음 보여 줄 곳 [x,y,w,h] · note 한 줄 · zones 바닥 [{k:'mat'|'dark', x,y,w,h}] · walls 벽 [{k:'mirror'|'wall'|'door'|'open', p:[x1,y1,x2,y2]}]
   items 기구 [{id, n 이름, k 모양, x,y 가운데, w,h 크기, r 회전(도, 시계 방향), mv 운동 목록, lb 이름표 자리 [dx,dy], off 못 쓰는 까닭, ask 확인할 것, sx 의자가 기구 가운데에서 오른쪽으로 벗어난 만큼}]
   cams 촬영 자리 {운동: {x,y 휴대폰, tx,ty 사람, face 사람이 보는 쪽(도, 0이 위, 누우면 머리 쪽), lie 누움, land 가로, t 방향, h 높이, d 거리(m), put 휴대폰 둘 곳, me 설 자리}}
   door 들어오는 문 {x,y,n} · go 운동하는 자리 {운동: {x,y 사람, f 보는 쪽(도, 0이 위, 누우면 머리 쪽), lie 누움, to [x,y] 걸어가서 멈출 곳(기구 옆), take 먼저 들를 곳의 이름, t [[머리말, 할 일]…]}}
   stops 먼저 들르는 곳 {이름: {x,y, i 기구}} · bar 빈 바의 무게(kg, 없으면 20). t의 {kg} {판} 자리에는 그날의 무게가 들어가고, |가 있으면 뒤쪽은 무게가 0일 때의 글이다
   기구 모양은 r이 0일 때 쓰는 사람이 위쪽을 본다(누우면 머리가 위쪽). */
export const GymMap=(()=>{
 const r=(x,y,w,h,c,q=2)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" class="${c}"/>`,l=(x1,y1,x2,y2,c,w)=>`<path d="M${x1} ${y1}L${x2} ${y2}" class="${c}" stroke-width="${w}"/>`,ci=(x,y,q,c)=>`<circle cx="${x}" cy="${y}" r="${q}" class="${c}"/>`;
 const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
 const K={
  bench:()=>r(-60,-44,8,16,'mst')+r(52,-44,8,16,'mst')+r(-34,60,68,8,'mst')+r(-15,-56,30,118,'mpd',6)+r(-104,-40,208,5,'mbr')+r(-90,-60,8,45,'mgr')+r(82,-60,8,45,'mgr')+r(-80,-54,6,33,'mrd')+r(74,-54,6,33,'mrd'),
  flat:(w,h)=>r(-w/2,-h/2+6,w,9,'mst')+r(-w/2,h/2-15,w,9,'mst')+r(-15,-h/2,30,h,'mpd',6),
  rack:(w,h)=>r(-w/2,-h/2,w,h,'mst',4)+rep(Math.floor(w/22),i=>{const x=-w/2+7+i*22;return r(x,-h/2+4,12,h/2-6,'mpd',3)+r(x,3,12,h/2-6,i%3?'mpd':'mrd',3)}),
  cable:(w,h)=>r(-w/2,-h/2,13,h,'mst')+r(w/2-13,-h/2,13,h,'mst')+r(-w/2,-h/4-4,w,9,'mst')+r(-34,-h/4-14,30,28,'mpd')+r(4,-h/4-14,30,28,'mpd')+l(-19,-h/4+14,-19,h/2-8,'mln',2)+l(19,-h/4+14,19,h/2-8,'mln',2)+r(-32,h/2-12,26,6,'mbr'),
  lat:(w,h,i)=>r(-w/2,-74,w,12,'mwh')+`<g transform="translate(${i.sx||0} 0)">`+r(-32,62,64,12,'mwh')+r(-6,-74,12,146,'mwh')+r(-17,-72,34,24,'mpd')+`<path d="M-62 -2Q-40 -14 0 -14T62 -2" class="mln" stroke-width="5"/>`+r(-30,8,60,15,'mrd',7)+r(-18,28,36,30,'mpd',8)+'</g>',
  legpress:()=>r(-34,-100,12,200,'mst')+r(22,-100,12,200,'mst')+r(-38,-84,76,14,'mpd')+r(-26,22,52,38,'mbu',7)+r(-26,62,52,22,'mbu',7)+r(38,10,20,60,'mpd'),
  legext:()=>r(-46,-34,24,70,'mgo',8)+r(-42,-16,16,34,'mpd')+r(-14,-52,42,14,'mpd',7)+r(-15,-30,44,46,'mpd',9)+r(-13,22,40,15,'mpd',7)+l(-22,-10,-14,-10,'mln',6),
  fly:()=>r(-62,-42,22,78,'mwh',6)+r(-58,-22,14,40,'mpd')+r(-34,34,68,11,'mwh')+r(-17,-16,34,32,'mpd',8)+r(-19,20,38,14,'mpd',6)+l(-19,26,-52,-16,'mw2',8)+l(19,26,52,-16,'mw2',8)+r(-58,-32,12,26,'mpd',5)+r(46,-32,12,26,'mpd',5),
  hip:()=>r(-58,24,116,10,'mwh')+r(-58,72,116,10,'mwh')+r(-58,24,10,58,'mwh')+r(48,24,10,58,'mwh')+r(-6,-80,12,110,'mwh')+r(10,38,34,30,'mpd')+r(-20,-20,40,42,'mpd',8)+r(-21,22,42,13,'mrd',6)+`<g transform="rotate(-24 -14 -20)">`+r(-26,-76,20,56,'mpd',9)+`</g><g transform="rotate(24 14 -20)">`+r(6,-76,20,56,'mpd',9)+'</g>',
  core:()=>r(-40,-60,10,118,'mst')+r(30,-60,10,118,'mst')+r(-26,-58,20,16,'mpd')+r(6,-58,20,16,'mpd')+r(-28,-38,56,11,'mbu',5)+r(-20,-18,40,38,'mbu',9)+r(-26,26,52,13,'mbu',6)+r(-26,46,52,20,'mpd'),
  roman:()=>r(-24,-58,48,9,'mst')+r(-24,50,48,9,'mst')+r(-4,-56,8,112,'mst')+r(-28,-24,25,26,'mbu',6)+r(3,-24,25,26,'mbu',6)+r(-24,28,48,11,'mbu',5),
  situp:()=>r(-22,-62,44,8,'mst')+r(-26,54,52,8,'mst')+r(-17,-58,34,104,'mbu',9)+r(-24,48,48,9,'mpd',4),
  invert:()=>r(-30,-40,60,10,'mwh')+r(-30,40,60,10,'mwh')+r(-32,-40,9,90,'mwh')+r(23,-40,9,90,'mwh')+r(-18,-58,36,84,'mpd',9)+r(-24,38,48,11,'mpd',5),
  tread:()=>r(-37,-86,74,172,'mst',6)+r(-26,-56,52,138,'mpd',3)+r(-37,-88,74,20,'mpd',5),
  step:()=>r(-28,-62,56,10,'mst')+r(-28,54,56,10,'mst')+r(-6,-60,12,118,'mst')+r(-24,-8,18,44,'mpd',6)+r(6,-8,18,44,'mpd',6)+ci(0,-38,14,'mpd'),
  twist:()=>r(-24,-50,48,9,'mpd')+r(-5,-46,10,90,'mpd')+ci(0,34,22,'mpd')+ci(0,-14,13,'mst'),
  hoop:()=>ci(0,-6,34,'mhp')+ci(0,-6,27,'mhp')+r(-30,34,60,8,'mst'),
  bike:()=>r(-22,-58,44,9,'mst')+r(-22,50,44,9,'mst')+r(-7,-56,14,110,'mpd',5)+r(-24,-34,48,8,'mpd',4)+r(-13,14,26,30,'mpd',10),
  ab:()=>r(-5,-52,10,104,'mpd')+r(-24,-52,48,10,'mpd',5)+r(-15,4,30,30,'mpd',8),
  balls:()=>ci(-24,0,28,'mpk')+ci(26,8,28,'mbl'),
  ez:()=>`<path d="M-60 0H-26L-14 -7L0 3L14 -7L26 0H60" class="mln" stroke-width="5"/>`+r(-56,-11,7,22,'mrd')+r(49,-11,7,22,'mrd'),
  bar:()=>l(-100,0,100,0,'mln',5)+r(-88,-22,8,44,'mgr')+r(80,-22,8,44,'mgr')+r(-78,-16,6,32,'mrd')+r(72,-16,6,32,'mrd'),
  pull:(w)=>r(-w/2-12,-9,12,18,'mwd',1)+r(w/2,-9,12,18,'mwd',1)+l(-w/2,0,w/2,0,'mln',6)+r(-w/2+8,-5,18,10,'mpd',4)+r(w/2-26,-5,18,10,'mpd',4),
  dip:(w,h)=>r(-w/2,-h/2,w,9,'mst')+r(-w/2,h/2-9,w,9,'mst')+r(-w/2+6,-h/2,8,h,'mst')+r(w/2-14,-h/2,8,h,'mst')+r(-w/2+4,-h/4,12,h/2,'mpd',5)+r(w/2-16,-h/4,12,h/2,'mpd',5),
  ymat:(w,h)=>r(-w/2,-h/2,w,h,'mym',5)+l(-w/2+7,-h/2+10,w/2-7,-h/2+10,'mys',2),
  pillar:(w,h)=>r(-w/2,-h/2,w,h,'mpl',1),
  box:(w,h)=>r(-w/2,-h/2,w,h,'mst',3)};
 const plate=q=>`<path d="M${rep(12,i=>(i?'L':'')+(q*Math.sin(i*Math.PI/6)).toFixed(1)+' '+(-q*Math.cos(i*Math.PI/6)).toFixed(1))}Z"/>`;
 /* 위에서 본 사람(위쪽을 봄)과 휴대폰 */
 const man=(x,y,a,k=1,lie)=>`<g transform="translate(${x} ${y}) rotate(${a}) scale(${k})">`+(lie?`<path d="M-9 20L-13 58L-15 88M9 20L13 58L15 88" class="hml"/><ellipse cx="0" cy="0" rx="26" ry="15" class="hmn"/><circle cy="-27" r="13" class="hmh"/>`:`<ellipse rx="29" ry="13" cy="3" class="hmn"/><circle r="13.5" class="hmh"/><path d="M0 -27l-8 11h16z" class="hmn"/>`)+'</g>';
 function phone(x,y,tx,ty,land,s=1){const a=Math.atan2(ty-y,tx-x),q=land?.5:.33,d=Math.hypot(tx-x,ty-y)+55,p=v=>`${(x+d*Math.cos(a+v)).toFixed(0)} ${(y+d*Math.sin(a+v)).toFixed(0)}`;
  return`<path d="M${x} ${y}L${p(-q)}L${p(q)}Z" class="cone"/><g transform="translate(${x} ${y}) rotate(${(a*180/Math.PI+90).toFixed(0)}) scale(${s})"><rect x="-21" y="-8" width="42" height="16" rx="5" class="phn"/><circle cx="0" cy="-8" r="5" class="phl"/></g>`}
 const E=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 /* o: pins [{x,y,t 번호,ok 다 했음,a 누르면 할 일,n 읽어 줄 이름}] · path 걸어갈 길 · me {x,y,f 보는 쪽,lie} 설 자리 · tags [{x,y,t}] 글 · lit [기구] 이것만 밝게 · use [기구] 오늘 쓰는 것
    cam 촬영 자리를 그릴 운동 · view 보여 줄 곳 · crop 한 자리만 크게 잘라 낼 곳 · px 화면 너비 */
 function svg(P,o={}){const vb=o.crop||o.view||[-16,-16,P.w+32,P.h+32],px=o.px||366,fs=(o.crop?13:o.view||P.w<800?11.5:10)*Math.max(1,px/470)*vb[2]/px,cam=o.cam&&P.cams&&P.cams[o.cam],lit=o.lit||cam&&o.crop&&(P.items||[]).filter(i=>(i.mv||[]).includes(o.cam)).map(i=>i.id),on=i=>lit?lit.includes(i.id):(i.mv||[]).length>0;
  let s=`<svg class="map" viewBox="${vb.join(' ')}" role="group" aria-label="${E(P.n)} 지도"><defs><pattern id="wd" width="240" height="60" patternUnits="userSpaceOnUse"><path d="M0 0H240M0 20H240M0 40H240M60 0V20M180 20V40M110 40V60" class="wdl"/></pattern></defs>`;
  s+=`<rect x="-14" y="-14" width="${P.w+28}" height="${P.h+28}" class="mfr"/><rect width="${P.w}" height="${P.h}" class="mfl"/><rect width="${P.w}" height="${P.h}" fill="url(#wd)"/>`;
  for(const z of P.zones||[])s+=r(z.x,z.y,z.w,z.h,z.k==='mat'?'mzm':z.k==='dark'?'mzd':'mzr',0)+(z.n&&!o.crop?`<text x="${z.x+z.w/2}" y="${z.y+z.h/2}" class="mzt" font-size="${fs*.88}">${E(z.n)}</text>`:'');
  for(const q of P.walls||[])s+=q.k==='open'?l(...q.p,'mop',9):l(...q.p,q.k==='mirror'?'mmr':q.k==='door'?'mdo':'mwl',12);
  if(cam&&!o.crop)s+=phone(cam.x,cam.y,cam.tx,cam.ty,cam.land);
  /* 번호표에 가리는 이름은 오늘 쓰는 기구가 아니면 적지 않는다 */
  const hid=(i,x,y)=>!(o.use||[]).includes(i.id)&&(o.pins||[]).some(p=>Math.abs(p.x-x)<fs*(i.n.length*.5+.6+.45*String(p.t).length)&&Math.abs(p.y-y+fs*.35)<fs*1.6);
  /* 이름이 설 사람을 가리는지: 글의 자리를 사람의 자리로 옮겨 본다 */
  const mk=Math.max(1,fs*.075),on1=(x,y,wd)=>{if(!o.me||cam)return false;const a=-(o.me.f||0)*Math.PI/180,g=fs*.4/mk;for(let n=-4;n<5;n++){const dx=(x+wd*n/4-o.me.x)/mk,dy=(y-fs*.35-o.me.y)/mk,u=Math.abs(dx*Math.cos(a)-dy*Math.sin(a)),v=dx*Math.sin(a)+dy*Math.cos(a);if(o.me.lie?u<28+g&&v>-42-g&&v<92+g:u<31+g&&v>-29-g&&v<17+g)return true}return false};
  let t='';for(const i of P.items||[]){const f=K[i.k]||K.box,q=on(i),id=E(i.id),tilt=(i.r||0)*Math.PI/180,bh=Math.abs((i.w||100)*Math.sin(tilt))+Math.abs((i.h||100)*Math.cos(tilt)),soft=/^(bar|ymat)$/.test(i.k)&&(o.use||lit)&&!(o.use||lit).includes(i.id);      // 바벨과 매트는 오늘 쓸 때만 또렷하게
   s+=`<g class="it${q?'':' dim'}${soft?' soft':''}${i.off?' off':''}" data-item="${id}" ${o.crop?'':`role="button" tabindex="0" aria-label="${E(i.n)}"`} transform="translate(${i.x} ${i.y}) rotate(${i.r||0})"><g transform="translate(4 6)" class="shd">${r(-(i.w||60)/2,-(i.h||60)/2,i.w||60,i.h||60,'',8)}</g>${f(i.w||60,i.h||60,i)}</g>`;
   const lb=i.lb||[0,bh/2+fs*1.05];if(i.n&&i.lb!==0&&(q||!lit||cam)&&!hid(i,i.x+lb[0],i.y+lb[1])&&!((o.view||o.crop&&!cam)&&(i.x<vb[0]||i.x>vb[0]+vb[2]||i.y>vb[1]+vb[3]))){const wd=(i.n.length*.52+.25)*fs,lx=Math.max(vb[0]+wd,Math.min(vb[0]+vb[2]-wd,i.x+lb[0])),fit=y=>o.view||o.crop?Math.max(vb[1]+fs*1.1,Math.min(vb[1]+vb[3]-fs*.45,y)):y;let ly=fit(i.y+lb[1]);if(on1(lx,ly,wd)){ly=fit(i.y-bh/2-fs*.4);if(on1(lx,ly,wd))continue}t+=`<text x="${lx.toFixed(0)}" y="${ly.toFixed(0)}" class="mlb${q?'':' dim'}${i.off&&!o.crop?' off':''}" font-size="${fs*(q?1:.9)}">${E(i.n)}</text>`+(i.off&&!o.crop?`<text x="${lx.toFixed(0)}" y="${(ly+fs*1.05).toFixed(0)}" class="mlb off" font-size="${fs*.9}">사용금지</text>`:'')}}
  if(o.path)s+=`<path d="${o.path}" class="rt0" stroke-width="${(fs*.62).toFixed(1)}"/><path d="${o.path}" class="rt" stroke-width="${(fs*.34).toFixed(1)}"/>`;
  for(const q of o.tags||[])t+=`<text x="${q.x}" y="${q.y}" class="mlb${q.c?' '+q.c:''}" font-size="${fs}">${E(q.t)}</text>`;
  if(cam&&o.crop){const dx=cam.x-cam.tx,dy=cam.y-cam.ty,d=Math.hypot(dx,dy)||1,q=(x,y,k,w)=>`<text x="${Math.max(vb[0]+fs*2.2,Math.min(vb[0]+vb[2]-fs*2.2,x+dx/d*k)).toFixed(0)}" y="${Math.max(vb[1]+fs*1.2,Math.min(vb[1]+vb[3]-fs*.5,y+dy/d*k+fs*.35)).toFixed(0)}" class="mlb who" font-size="${fs*1.05}">${w}</text>`;
   s+=phone(cam.x,cam.y,cam.tx,cam.ty,cam.land,1.25)+man(cam.tx,cam.ty,cam.face||0,1.1,cam.lie);t+=q(cam.x,cam.y,44,'휴대폰')+q(cam.tx,cam.ty,cam.lie?-52:-40,'나')}
  else if(o.me)s+=man(o.me.x,o.me.y,o.me.f||0,mk,o.me.lie);
  for(const q of o.pins||[]){const w=String(q.t).length;t+=`<g class="bdg${q.ok?' ok':''}"${q.a?` data-a="${E(q.a)}" role="button" tabindex="0" aria-label="${E(q.n)}"`:''} transform="translate(${q.x} ${q.y})">${w>1?`<path d="M${-fs*.31*w} ${-fs*1.02}H${fs*.31*w}A${fs*1.02} ${fs*1.02} 0 0 1 ${fs*.31*w} ${fs*1.02}H${-fs*.31*w}A${fs*1.02} ${fs*1.02} 0 0 1 ${-fs*.31*w} ${-fs*1.02}Z"/>`:plate(fs*1.12)}${q.ok?`<path class="chk" d="M${-fs*.42} 0l${fs*.3} ${fs*.33}l${fs*.55} ${-fs*.62}" stroke-width="${fs*.2}"/>`:`<text y="${fs*.36}" font-size="${fs}">${E(q.t)}</text>`}</g>`}
  return s+t+'</svg>'}
 /* 지도를 누른 곳에서 가장 가까운 기구. 작은 기구도 잘 눌리게 화면 22px까지는 봐준다 */
 function hit(el,P,e){const b=el.getBoundingClientRect(),v=el.viewBox.baseVal,k=v.width/b.width,x=v.x+(e.clientX-b.left)*k,y=v.y+(e.clientY-b.top)*k;let m=null,md=22*k;
  for(const i of P.items||[]){const a=-(i.r||0)*Math.PI/180,dx=x-i.x,dy=y-i.y,u=Math.abs(dx*Math.cos(a)-dy*Math.sin(a))-(i.w||60)/2,w=Math.abs(dx*Math.sin(a)+dy*Math.cos(a))-(i.h||60)/2,d=Math.hypot(Math.max(0,u),Math.max(0,w))+((i.mv||[]).length?0:6*k);if(d<md){md=d;m=i}}return m}
 /* 지도에 자리가 없는 운동: 사람과 휴대폰의 방향만 */
 function plain(c){const a=(c.deg||0)*Math.PI/180,d=150,x=Math.round(d*Math.sin(a)),y=Math.round(-d*Math.cos(a)),cy=c.lie?20:0;
  return`<svg class="map cam" viewBox="-190 ${c.lie?-150:Math.min(-90,y-60)} 380 ${c.lie?310:Math.max(180,Math.abs(y)+130)}" aria-hidden="true">${phone(x,y+cy,0,cy,c.land,1.2)}${man(0,c.lie?-14:0,0,1.25,c.lie)}<text x="0" y="${c.lie?-74:-46}" class="mlb" font-size="17">${c.lie?'머리 쪽':'몸 앞'}</text></svg>`}
 return{svg,hit,plain}})();
