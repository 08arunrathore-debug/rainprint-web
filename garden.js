'use strict'
const $=id=>document.getElementById(id), names=['classic','slide','run'],titles=['Classic','Slide & Rain','Rain Run']
const answers=['B','AA','AAB','AACB','AAACB','A L1','A A D0','B B U2','B B B D1','B B U1 B','UR','RD','LD','UL','UD'].map((s,i)=>i>=5&&i<10?s.split(' '):Array.from(s))
const prints=['100001100','110000100','000010011','011011000','001010000']
const maps=[[18,[0,1,6,10],[4,13]],[6,[4,10,13,21],[8,14]],[4,[2,10,12,20],[3,18]],[14,[1,4,21,24],[6,9]],[12,[0,4,9,24],[7,22]]]
function rain(seq){
 let b=Array(9).fill(0)
 for(const m of seq){
 if(m.length===1){
 let c='ABC'.indexOf(m)
 for(let r=0;r<9;r+=3){
 if(b[r+c]){b[r+c]=0;b[r+(c+1)%3]=1;break}
 b[r+c]=1
 }
 }else{
 let line=[0,1,2].map(j=>'LR'.includes(m[0])?3*m[1]+j:3*j+Number(m[1]))
 let old=b.slice()
 line.forEach((k,j)=>b[k]=old[line[(j+('LU'.includes(m[0])?1:2))%3]])
 }
 }
 return b.join('')
}
function board(i,h){
 if(i<10){
 let goal=i<5?rain(answers[i]):prints[i-5],cells=rain(h)
 return {goal,cells:[...cells],win:goal===cells,left:answers[i].length-(i>=5?1:0)-h.filter(m=>m.length===1).length}
 }
 let [x,rocks,f]=maps[i-10]
 for(let d of h){
 let step={U:-5,D:5,L:-1,R:1}[d]
 while(true){
 let y=x+step
 if(y<0||y>24||rocks.includes(y)||Math.abs(x%5-y%5)>1)break
 x=y;f=f.filter(t=>t!==x)
 }
 }
 return {cells:Array.from({length:25},(_,j)=>j===x?'●':rocks.includes(j)?'◆':f.includes(j)?'✿':maps[i-10][2].includes(j)?'✓':''),win:!f.length,left:2-h.length}
}
function legal(i,h,m){
 const b=board(i,h)
 if(b.win)return false
 if(i<10&&/^[ABC]$/.test(m))return b.left>0
 if(i>=10){if(!b.left||!/^[UDLR]$/.test(m))return false}
 else if(i<5||!/^[UDLR][012]$/.test(m)||h.some(x=>x.length===2))return false
 return board(i,h.concat(m)).cells.join('|')!==b.cells.join('|')
}
const key='rainprint.web.v1',fresh=()=>({score:Array(15).fill(0),paid:[],epoch:0})
let db=fresh(),persistent=true,mode=-1,id=0,h=[],dirty=false,show=false
function balance(s){return s.score.reduce((a,n)=>a+Math.max(n,0),0)-50*s.paid.length}
function fail(){persistent=false;$('notice').textContent='Storage unavailable or invalid. Session only on this page. Solutions disabled.'}
function validate(s){
 if(!Number.isSafeInteger(s.epoch)||!Array.isArray(s.score)||s.score.length!==15||!s.score.every(n=>[0,-1,10,12].includes(n))||!Array.isArray(s.paid)||new Set(s.paid).size!==s.paid.length||!s.paid.every(i=>Number.isInteger(i)&&i>=0&&i<15)||balance(s)<0)throw Error()
 if(s.epoch<0||s.score.some((x,i)=>x===-1&&!s.paid.includes(i)))throw Error()
}
let store,channel
function transaction(change){
 return new Promise((resolve,reject)=>{
 const tx=store.transaction('garden','readwrite'),table=tx.objectStore('garden'),q=table.get('state')
 let value
 tx.onabort=()=>reject(Error('Save failed'))
 tx.oncomplete=()=>resolve(value)
 q.onsuccess=()=>{
 try{
 value=q.result
 if(value===undefined){
 const raw=localStorage.getItem(key)
 value=raw===null?fresh():JSON.parse(raw)
 }
 validate(value)
 if(change)change(value)
 validate(value)
 if(change||q.result===undefined)table.put(value,'state')
 }catch(e){tx.abort()}
 }
 })
}
async function update(change,buy=-1){
 const epoch=db.epoch,before=balance(db)
 let stale=false
 const apply=s=>{
 if(s.epoch!==epoch||(buy>=0&&!s.paid.includes(buy)&&balance(s)!==before)){stale=true;return}
 change(s)
 }
 if(!persistent){
 if(buy>=0){$('hint').textContent='Solutions require a working save.';return}
 apply(db);draw();return
 }
 try{
 db=await transaction(apply)
 if(channel)channel.postMessage('sync')
 if(stale){if(epoch!==db.epoch)route();else draw();$('notice').textContent='Garden changed in another tab. Check your points and try again.';return}
 if(buy===id&&buy>=0)show=db.paid.includes(buy)
 $('notice').textContent=''
 draw()
 }catch(e){
 show=false;draw()
 $('notice').textContent='Save failed. No solution revealed. Reload and retry.'
 }
}
async function refresh(){
 if(!persistent||!store)return
 const epoch=db.epoch
 try{db=await transaction();if(epoch!==db.epoch)route();else draw()}catch(e){fail()}
}
async function boot(){
 try{
 store=await new Promise((resolve,reject)=>{
 const q=indexedDB.open('rainprint.web.v2',1)
 q.onupgradeneeded=()=>q.result.createObjectStore('garden')
 q.onsuccess=()=>resolve(q.result)
 q.onerror=q.onblocked=()=>reject(Error())
 })
 db=await transaction()
 if(typeof BroadcastChannel==='function'){channel=new BroadcastChannel(key);channel.onmessage=refresh}
 }catch(e){fail()}
 route()
 document.body.dataset.ready='yes'
}
let pending=false
function step(m){
 if(pending||!document.body.dataset.ready)return
 if(mode<0||!legal(id,h,m))return
 clearFx()
 if(moving())cue={m,i:id,old:board(id,h).cells,first:!db.score[id],points:balance(db)}
 h.push(m)
 const i=id,reward=dirty?10:12
 if(board(i,h).win){pending=true;return update(s=>{s.score[i]=s.paid.includes(i)?s.score[i]||-1:Math.max(s.score[i],reward)}).finally(()=>{pending=false})}
 draw()
}
function start(i){clearFx();id=i;h=[];dirty=false;show=false;draw()}
function btn(parent,label,fn,active=false){
 let b=document.createElement('button');b.textContent=label;b.onclick=fn;b.setAttribute('aria-current',String(active));$(parent).append(b);return b
}
function tiles(el,cells){
 let labels=cells.map(c=>({'1':'wet','0':'dry','●':'drop','◆':'rock','✿':'flower','✓':'watered','':'empty'})[c])
 $(el).style.gridTemplateColumns='repeat('+Math.sqrt(cells.length)+',1fr)'
 $(el).innerHTML=cells.map(c=>'<span data-w="'+(c==='1'||c==='●')+'">'+(c==='1'?'●':c==='0'?'':c)+'</span>').join('')
 $(el).setAttribute('aria-label',(el==='target'?'Target ':'Board ')+labels.join(', '))
}
function label(m){return m.length===1?m:('LR'.includes(m[0])?'Row '+(+m[1]+1):'Col '+'ABC'[m[1]])+({L:' ←',R:' →',U:' ↑',D:' ↓'})[m[0]]}
function draw(){
 const effect=cue;clearFx()
 const focus=document.activeElement,group=focus&&focus.parentElement,idx=group?Array.from(group.children).indexOf(focus):-1
 $('points').textContent=balance(db)+' pts'
 if(mode<0){
 if(!$('flowers'))return
 let n=db.score.filter(Boolean).length
 $('count').textContent=n===15?'🌈 All fifteen flowers are in bloom!':n+' / 15 flowers in bloom'
 $('flowers').innerHTML=db.score.map((v,j)=>'<g transform="translate('+(38+j*59)+' '+(174+13*Math.sin(j*3))+')"><path d="M0 20V-12M0 10Q-17 10-16-3Q0-2 0 10" fill="#9fcd94" stroke="#9fcd94" stroke-width="3"/>'+(v?'<g class="petals" transform="translate(0 -14)" fill="'+['#adf5ff','#e6cbff','#ffbd85'][Math.floor(j/5)]+'">'+[0,72,144,216,288].map(a=>'<ellipse cy="-10" rx="8" ry="11" transform="rotate('+a+')"/>').join('')+'<circle r="6" fill="#ffe077"/></g>':'<ellipse cy="-11" rx="6" ry="9" fill="#bae1ac"/>')+'</g>').join('')
 gardenBloom();return
 }
 const b=board(id,h),paid=db.paid.includes(id)
 document.querySelector('h2').textContent=titles[mode]
 for(let k of ['levels','controls','moves','target'])$(k).replaceChildren()
 for(let j=mode*5;j<mode*5+5;j++)btn('levels',(j%5+1)+(db.score[j]?' ✓':''),()=>start(j),j===id)
 $('how').textContent=mode===2?'Glide to a rock ◆ or edge. Cross both flowers ✿ in two moves. Swipe or use arrow keys.':'Match the small print. A, B or C rains down a column. The first wet tile dries and wets its right neighbor, wrapping around.'+(mode?' Shift one row or column once by swipe or button.':'')
 if(b.goal)tiles('target',[...b.goal])
 tiles('board',b.cells)
 const actions=mode===2?['L','U','D','R']:['A','B','C']
 if(mode===1)for(let d of 'LRUD')for(let j=0;j<3;j++)actions.push(d+j)
 for(let m of actions)btn(m.length===1&&mode!==2?'controls':'moves',mode===2?{U:'↑',D:'↓',L:'←',R:'→'}[m]:label(m),()=>step(m)).disabled=!legal(id,h,m)
 $('status').textContent=b.win?'In bloom! '+(paid?'Assisted · no new points':'Best · '+db.score[id]+' pts'):b.left+(mode===2?' move':' drop')+(b.left===1?'':'s')+' left'+(mode===1&&!h.some(m=>m.length===2)?' · 1 shift':'')
 $('next').hidden=!b.win;$('undo').disabled=!h.length
 $('help').textContent=paid?'View solution':'Solution · 50 pts'
 $('hint').textContent=show&&paid?'From start · '+answers[id].map(label).join(' → ')+' · No new points.':''
 if(group&&['levels','controls','moves'].includes(group.id)){const el=group.children[idx];if(el&&!el.disabled)el.focus({preventScroll:true});else $(b.win?'next':'undo').focus({preventScroll:true})}
 if(effect)present(effect,b)
 if(!priming&&persistent)try{sessionStorage.setItem(key+mode,JSON.stringify({id,h,dirty,epoch:db.epoch}))}catch(e){}
}
if($('game')){
$('undo').onclick=()=>{clearFx();dirty=true;h.pop();draw()}
$('restart').onclick=()=>{clearFx();dirty=true;h=[];draw()}
$('next').onclick=()=>{if(id%5===4)location.href='../';else start(id+1)}
$('help').onclick=()=>{
 const i=id
 if(db.paid.includes(i)){show=true;draw();return}
 if(balance(db)<50){$('hint').textContent='You need 50 points. Try another puzzle.';return}
 if(confirm('Spend 50 Raindrop Points for this solution? You still play the moves. No new points on this puzzle.')){
 show=false;update(s=>{if(!s.paid.includes(i)&&balance(s)>=50)s.paid.push(i)},i)
 }
}
}
$('reset').onclick=()=>{if(confirm('Erase all web flowers, solutions and points?')){clearFx();try{sessionStorage.removeItem(key+'.bloom')}catch(e){}h=[];dirty=show=false;update(s=>Object.assign(s,fresh(),{epoch:s.epoch+1}))}}
function route(){clearFx();
 mode=names.indexOf(document.body.dataset.mode);h=[];dirty=show=false;id=mode*5
 if(mode>=0&&persistent)try{
 let r=JSON.parse(sessionStorage.getItem(key+mode))
 if(r&&r.epoch===db.epoch&&Number.isInteger(r.id)&&Math.floor(r.id/5)===mode&&Array.isArray(r.h)&&r.h.length<=5&&r.h.every((m,j)=>typeof m==='string'&&legal(r.id,r.h.slice(0,j),m))){id=r.id;h=r.h;dirty=!!r.dirty}
 }catch(e){}
 draw();scrollTo(0,0)
}
window.onfocus=refresh
window.onpageshow=e=>{if(e.persisted)refresh()}
window.onkeydown=e=>{if(mode<0||e.ctrlKey||e.metaKey||e.altKey)return
 if(mode<2&&/^[abc]$/i.test(e.key))step(e.key.toUpperCase())
 if(mode===2&&e.key.startsWith('Arrow')){e.preventDefault();step(e.key[5])}}
if($('board')){
let origin
$('board').onpointerdown=e=>{origin=e;$('board').setPointerCapture(e.pointerId)}
$('board').onpointerup=e=>{
 if(mode===0||!origin||origin.pointerId!==e.pointerId)return
 let dx=e.clientX-origin.clientX,dy=e.clientY-origin.clientY,r=$('board').getBoundingClientRect(),hor=Math.abs(dx)>Math.abs(dy)
 if(Math.max(Math.abs(dx),Math.abs(dy))>20)step((hor?dx>0?'R':'L':dy>0?'D':'U')+(mode===1?String(Math.floor(3*(hor?(origin.clientY-r.top)/r.height:(origin.clientX-r.left)/r.width))):''))
 origin=null
}
}
function motion(off){clearFx();$('motion').setAttribute('aria-pressed',String(!off));$('motion').setAttribute('aria-label','Decorative motion');document.body.classList.toggle('still',off);$('motion').textContent=off?'Motion off':'Motion on'}
// Presentation only. The board and reward store never wait for an animation.
let cue=null,animations=[],visible=true
const surface=$('board')||document.querySelector('main')
const moving=()=>visible&&!document.hidden&&!document.body.classList.contains('still')&&!!Element.prototype.animate
function clearFx(){
 cue=null
 for(const a of animations)a.cancel()
 animations=[]
 document.querySelectorAll('.weather').forEach(el=>el.remove())
 $('board')?.classList.remove('playing')
}
function animate(el,frames,ms,delay=0){
 const a=el.animate(frames,{duration:ms,delay,fill:'both',easing:'ease-in-out'})
 animations.push(a)
 a.onfinish=()=>{if(!el.closest('.weather')){a.cancel();animations=animations.filter(x=>x!==a)}}
 return a
}
function present(c,b){
 if(!moving()||!c||c.i!==id)return
 const root=$('board'),tiles=[...root.children],n=mode===2?5:3
 const box=root.getBoundingClientRect(),size=tiles[0].getBoundingClientRect().width
 const pitch=(box.width-size)/(n-1)
 const layer=document.createElement('div')
 layer.className='weather';layer.setAttribute('aria-hidden','true')
 const pos=i=>[i%n*pitch,Math.floor(i/n)*pitch]
 const xy=(x,y)=>'translate('+x+'px,'+y+'px)'
 function piece(i,v){
  const t=document.createElement('span'),[x,y]=pos(i)
  t.style.cssText='position:absolute;left:'+x+'px;top:'+y+'px;width:'+size+'px;height:'+size+'px'
  t.dataset.w=String(v==='1'||v==='●');t.textContent=v==='1'?'●':v==='0'?'':v
  layer.append(t);return t
 }
 const {old,m}=c
 let duration=440
 const pieces=old.map((v,i)=>piece(i,v))
 root.append(layer);root.classList.add('playing')
 if(mode===2){
  const from=old.indexOf('●'),to=b.cells.indexOf('●'),[x,y]=pos(from),[u,v]=pos(to)
  const distance=Math.max(Math.abs(x-u),Math.abs(y-v))
  duration=260+Math.round(distance/pitch)*70
  pieces[from].textContent='';pieces[from].dataset.w='false'
  const bead=piece(from,'●');bead.className='bead'
  animate(bead,[{transform:xy(0,0)},{transform:xy(u-x,v-y)+' scale(1.12,.88)',offset:.84},{transform:xy(u-x,v-y)}],duration)
  old.forEach((z,i)=>{
   if(z!=='✿'||b.cells[i]==='✿')return
   const [a,d]=pos(i),t=duration*.78*Math.hypot(a-x,d-y)/distance
   animate(pieces[i],[{opacity:1},{opacity:0,transform:'scale(1.4)'}],100,t-60)
   if(i!==to)animate(piece(i,'✓'),[{opacity:0},{opacity:1}],90,t)
  })
 }else if(m.length===2){
  const row='LR'.includes(m[0]),sign='LU'.includes(m[0])?-1:1
  const hop=k=>xy(row?k*pitch:0,row?0:k*pitch)
  for(let j=0;j<3;j++){
   const i=row?3*m[1]+j:3*j+Number(m[1])
   animate(pieces[i],[{transform:hop(0)},{transform:hop(sign)}],duration)
   if(j+sign<0||j+sign>2)animate(piece(i,old[i]),[{transform:hop(-3*sign)},{transform:hop(-2*sign)}],duration)
  }
 }else{
  const col='ABC'.indexOf(m),hit=old.findIndex((z,i)=>i%3===col&&z==='1'),last=hit<0?col+6:hit
  const fall=170+Math.floor(last/3)*100
  duration=fall+(hit<0?75:235)
  const drop=piece(col,'');drop.className='rain-bead'
  const side=hit<0?0:(col===2?-2:1)*pitch
  const top=pos(last)[1]
  const frames=[{transform:xy(0,-size),opacity:0},{opacity:1,offset:.15},{transform:xy(0,top),opacity:1,offset:fall/duration},{transform:xy(side,top)+' scale(.4)',opacity:0}]
  animate(drop,frames,duration)
  old.forEach((v,i)=>{
   if(v===b.cells[i])return
   const delay=i===hit?fall-40:i%3===col?95+100*Math.floor(i/3):duration-105
   animate(piece(i,b.cells[i]),[{opacity:0,transform:'scale(.68)'},{opacity:1,transform:'scale(1)'}],100,delay)
  })
 }
 // Hold the old presentation until the last frame, then reveal the real board.
 const localAnimations=new Set(animations)
 const lifetime=animate(layer,[{opacity:1},{opacity:1}],duration)
 localAnimations.add(lifetime)
 lifetime.onfinish=()=>{if(layer.isConnected){for(const anim of layer.getAnimations({subtree:true}))anim.cancel();layer.remove();root.classList.remove('playing')}lifetime.cancel();animations=animations.filter(x=>!localAnimations.has(x))}
 if(b.win){
  animate($('status'),[{transform:'scale(1)'},{transform:'scale(1.08)',color:'#86530a'},{transform:'scale(1)'}],320,duration)
  if(c.first&&db.score[id])try{sessionStorage.setItem(key+'.bloom',id)}catch(e){}
  if(c.points!==balance(db))animate($('points'),[{transform:'translateY(0)'},{transform:'translateY(-5px)'},{transform:'translateY(0)'}],320,duration)
 }
}
function gardenBloom(){
 let flower
 try{flower=sessionStorage.getItem(key+'.bloom');sessionStorage.removeItem(key+'.bloom')}catch(e){}
 Array.from($('flowers').children).forEach((g,i)=>{
  g.id='flower-'+i
  if(moving()&&String(i)===flower&&db.score[i])animate(g.querySelector('.petals'),[{opacity:0,transform:'translateY(0px) scale(.2)'},{opacity:1,transform:'translateY(-14px) scale(1.2)',offset:.8},{transform:'translateY(-14px) scale(1)'}],680)
 })
}
function watch(){
 if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{
  visible=e.isIntersecting
  document.body.classList.toggle('away',!visible)
  if(!visible)clearFx()
 }).observe(surface)
 document.addEventListener('visibilitychange',()=>{document.body.classList.toggle('sleep',document.hidden);if(document.hidden)clearFx()})
 for(const event of ['resize','orientationchange','pagehide'])window.addEventListener(event,clearFx)
}

watch()
const preference=matchMedia('(prefers-reduced-motion: reduce)')
function applyMotion(){let off=preference.matches;try{off=off||sessionStorage.getItem(key+'.quiet')==='1'}catch(e){}motion(off);$('motion').disabled=preference.matches;$('motion').title=preference.matches?'Reduced motion is enabled in your device settings.':''}
applyMotion()
preference.onchange=applyMotion
$('motion').onclick=()=>{if(preference.matches)return;const off=!document.body.classList.contains('still');motion(off);try{sessionStorage.setItem(key+'.quiet',off?'1':'0')}catch(e){}}
window.onpointermove=e=>{if(mode<0&&$('flowers')&&moving()&&e.pointerType==='mouse')$('drop').style.transform='translate('+(e.clientX+8)+'px,'+(e.clientY+10)+'px) rotate(45deg)'}
let priming=true
if($('game')){mode=names.indexOf(document.body.dataset.mode);id=mode*5;draw()}
priming=false
boot()
