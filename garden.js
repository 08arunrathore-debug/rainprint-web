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
 if(mode<0)return
 if(!legal(id,h,m)){rejectMove();return}
 clearFx()
 if(moving())cue={m,i:id,old:board(id,h).cells,first:!db.score[id],points:balance(db)}
 h.push(m)
 const i=id,reward=dirty?10:12
 if(board(i,h).win){pending=true;return update(s=>{s.score[i]=s.paid.includes(i)?s.score[i]||-1:Math.max(s.score[i],reward)}).finally(()=>{pending=false})}
 draw()
}
function start(i){clearFx();id=i;h=[];dirty=false;show=false;draw();boardEntrance()}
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
 const effect=cue,oldHint=$('hint')?.textContent;clearFx()
 const focus=document.activeElement,group=focus&&focus.parentElement,idx=group?Array.from(group.children).indexOf(focus):-1
 $('points').textContent=balance(db)+' pts'
 if(mode<0){
 if(!$('flowers'))return
 let n=db.score.filter(Boolean).length
 $('count').textContent=n===15?'🌈 All fifteen flowers are in bloom!':n+' / 15 flowers in bloom'
 $('count').style.setProperty('--garden-progress',String(n/15))
 const colors=['#a6edf7','#88d9ec','#c2f7ff','#77d3e1','#dcf9f8','#d8bafa','#eecaf5','#a9b1eb','#f0c7e6','#cfc2ff','#ffc980','#f4b66c','#ffe1a1','#f9a96a','#ffd17d']
 for(let j=0;j<15;j++){
  const grown=!!db.score[j],x=32+j*59,y=260+7*Math.sin(j*2),tall=28+j%4*4
  let g=$('flower-'+j)
  if(!g){g=document.createElementNS('http://www.w3.org/2000/svg','g');g.id='flower-'+j;$('flowers').append(g)}
  if(g.dataset.grown===String(grown))continue
  g.dataset.grown=String(grown);g.setAttribute('transform','translate('+x+' '+y+')')
  const petals=Array.from({length:5+j%3},(_,i)=>'<ellipse class="petal" cy="-10" rx="'+(6+j%3)+'" ry="'+(10+j%2*2)+'" transform="rotate('+(i*360/(5+j%3))+')"/>').join('')
  g.innerHTML='<g class="flower-body '+(j%3===0?'sway':'')+'" style="--delay:'+(-.7*j)+'s"><ellipse class="seed" cy="1" rx="8" ry="2.5" fill="#0d403e" opacity=".5"/><path class="stem" d="M0 0 Q-4 -'+(tall/2)+' 0 -'+tall+'" fill="none" stroke="#b3d49b" stroke-width="3" stroke-linecap="round"/><path class="leaves" d="M-1 -10Q-22 -12 -17 -23Q1 -25 -1 -10 M0 -17Q20 -17 16 -29Q4 -31 0 -17" fill="#a5cd97" stroke="#8fc487" stroke-width="1"/><g transform="translate(0 -'+tall+')">'+(grown?'<g class="petals" fill="'+colors[j]+'">'+petals+'<circle r="6" fill="#ffe29a"/><circle r="2.5" fill="#f5b94b"/></g>':'<ellipse cy="-3" rx="5.5" ry="8" class="bud" fill="#c1d9a6"/>')+'</g></g>'
 }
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
 $('status').classList.toggle('won',b.win)
 $('status').textContent=b.win?'In bloom! '+(paid?'Assisted · no new points':'Best · '+db.score[id]+' pts'):b.left+(mode===2?' move':' drop')+(b.left===1?'':'s')+' left'+(mode===1&&!h.some(m=>m.length===2)?' · 1 shift':'')
 $('next').hidden=!b.win;$('undo').disabled=!h.length
 $('help').textContent=paid?'View solution':'Solution · 50 pts'
 $('hint').textContent=show&&paid?'From start · '+answers[id].map(label).join(' → ')+' · No new points.':''
 if(group&&['levels','controls','moves'].includes(group.id)){const el=group.children[idx];if(el&&!el.disabled)el.focus({preventScroll:true});else $(b.win?'next':'undo').focus({preventScroll:true})}
 if(effect)present(effect,b)
 if(oldHint!==$('hint').textContent&&show&&paid&&moving())animate($('hint'),[{opacity:.6,transform:'translateY(3px)'},{opacity:1,transform:'none'}],260)
 if(!priming&&persistent)try{sessionStorage.setItem(key+mode,JSON.stringify({id,h,dirty,epoch:db.epoch}))}catch(e){}
}
if($('game')){
$('undo').onclick=()=>{clearFx();if(h.length&&moving())cue={m:h.at(-1),i:id,old:board(id,h).cells,reverse:true};dirty=true;h.pop();draw()}
$('restart').onclick=()=>{clearFx();dirty=true;h=[];draw();boardEntrance(true)}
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
function motion(off){clearFx();$('motion').setAttribute('aria-pressed',String(!off));$('motion').setAttribute('aria-label','Decorative motion');document.body.classList.toggle('still',off);document.documentElement.classList.toggle('still-page',off);$('motion').textContent=off?'Motion off':'Motion on'}
// Presentation only. The board and reward store never wait for an animation.
let cue=null,animations=[],visible=true,scoreFrame=0
const surface=$('board')||document.querySelector('main')
const moving=()=>visible&&!document.hidden&&!document.body.classList.contains('still')&&!!Element.prototype.animate
function clearFx(){
 cue=null
 cancelAnimationFrame(scoreFrame);scoreFrame=0;$('points').removeAttribute('data-count')
 document.querySelectorAll('.goal-celebration').forEach(el=>el.remove())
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
function rejectMove(){
 if(!moving()||!$('board'))return
 clearFx()
 animate($('board'),[{transform:'translateX(0)'},{transform:'translateX(-3px)'},{transform:'translateX(3px)'},{transform:'none'}],160)
}
function boardEntrance(reset=false){
 if(!moving()||!$('board'))return
 animate($('board'),reset?[{transform:'scale(.96)',opacity:.7},{transform:'none',opacity:1}]:[{transform:'translateY(7px) scale(.99)',opacity:.72},{transform:'none',opacity:1}],230)
}
function pointsCount(from,to,delay=0){
 if(from===to||!moving())return
 const el=$('points'),begin=performance.now()+delay
 const tick=t=>{
  if(!moving()){el.removeAttribute('data-count');return}
  const n=Math.max(0,Math.min(1,(t-begin)/380))
  el.dataset.count=Math.round(from+(to-from)*(1-Math.pow(1-n,3)))+' pts'
  if(n<1)scoreFrame=requestAnimationFrame(tick);else{el.removeAttribute('data-count');scoreFrame=0}
 };scoreFrame=requestAnimationFrame(tick)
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
 function ring(i,delay=0){const t=piece(i,'');t.className='fx-ring';animate(t,[{transform:'scale(.2)',opacity:.9},{transform:'scale(1.1)',opacity:0}],240,Math.max(0,delay));return t}
 function splash(i,delay){const [x,y]=pos(i);for(const [dx,dy] of [[-.3,-.23],[.35,-.26],[.05,.23]]){const t=document.createElement('span');t.className='fx-spark';const d=Math.max(4,size*.09);t.style.cssText='left:'+(x+size/2-d/2)+'px;top:'+(y+size/2-d/2)+'px;width:'+d+'px;height:'+d+'px';layer.append(t);animate(t,[{transform:'none',opacity:0},{opacity:.9,offset:.24},{transform:xy(dx*size,dy*size),opacity:0}],180,Math.max(0,delay))}}
 function stripe(index,row){const t=document.createElement('span');t.className='fx-direction';let [x,y]=pos(index);t.style.cssText='left:'+(row?0:x)+'px;top:'+(row?y:0)+'px;width:'+(row?box.width:size)+'px;height:'+(row?size:box.height)+'px';layer.append(t);animate(t,[{opacity:.18},{opacity:.5},{opacity:0}],210)}
 let duration=420
 const pieces=old.map((v,i)=>piece(i,v))
 root.append(layer);root.classList.add('playing')
 if(mode===2){
  const from=old.indexOf('●'),to=b.cells.indexOf('●'),[x,y]=pos(from),[u,v]=pos(to)
  const dx=u-x,dy=v-y,distance=Math.max(Math.abs(dx),Math.abs(dy)),horizontal=dx!==0
  const hops=Math.round(distance/pitch),direction=horizontal?Math.sign(dx):Math.sign(dy)
  duration=460+hops*95
  const arrive=.80,at=ratio=>duration*(.12+(.68*ratio))
  // The path is decorative only: derive its extent and flower contacts from the actual solved board.
  const trail=document.createElement('span');trail.className='fx-trail run-current'
  const thick=Math.max(5,size*.19)
  trail.style.cssText='left:'+(Math.min(x,u)+size/2-(horizontal?0:thick/2))+'px;top:'+(Math.min(y,v)+size/2-(horizontal?thick/2:0))+'px;width:'+(horizontal?distance:thick)+'px;height:'+(horizontal?thick:distance)+'px;transform-origin:'+(horizontal?(direction>0?'left center':'right center'):(direction>0?'center top':'center bottom'))
  layer.append(trail)
  const scaled=q=>horizontal?'scaleX('+q+')':'scaleY('+q+')'
  animate(trail,[{transform:scaled(.02),opacity:0},{transform:scaled(.02),opacity:.8,offset:.12},{transform:scaled(1),opacity:.85,offset:arrive},{transform:scaled(1),opacity:0}],duration)
  pieces[from].textContent='';pieces[from].dataset.w='false'
  const bead=piece(from,'');bead.className='bead fx-run-drop';bead.style.left=(x+size*.15)+'px';bead.style.top=(y+size*.15)+'px';bead.style.width=size*.7+'px';bead.style.height=size*.7+'px'
  const stretch=(a,b)=>horizontal?' scale('+a+','+b+')':' scale('+b+','+a+')'
  animate(bead,[{transform:xy(0,0)+stretch(1,1)},{transform:xy(-dx*.04,-dy*.04)+stretch(.82,1.17),offset:.10},{transform:xy(dx*.34,dy*.34)+stretch(1.13,.89),offset:.35},{transform:xy(dx*.78,dy*.78)+stretch(1.09,.94),offset:.64},{transform:xy(dx,dy)+stretch(.76,1.23),offset:arrive},{transform:xy(dx,dy)+stretch(1.08,.95),offset:.91},{transform:xy(dx,dy)+stretch(1,1)}],duration)
  ring(to,duration*arrive-25);splash(to,duration*arrive-15)
  old.forEach((z,i)=>{
   const watered=!c.reverse&&z==='✿'&&b.cells[i]!=='✿'
   const restored=c.reverse&&z!=='✿'&&b.cells[i]==='✿'
   if(!watered&&!restored)return
   const [a,d]=pos(i),t=at(Math.min(1,Math.hypot(a-x,d-y)/Math.max(1,distance)))
   if(watered){
    animate(pieces[i],[{opacity:1},{opacity:0,transform:'scale(1.4)'}],135,Math.max(0,t-45))
    if(i!==to)animate(piece(i,'✓'),[{opacity:0},{opacity:1}],130,t)
    ring(i,t-30);splash(i,t);const fl=piece(i,'✿');fl.className='fx-bloom';animate(fl,[{transform:'scale(.45)',opacity:0},{transform:'scale(1.45)',opacity:1,offset:.45},{transform:'scale(.9)',opacity:0}],300,Math.max(0,t-35))
   }else{
    animate(pieces[i],[{opacity:1},{opacity:0}],140,t)
    animate(piece(i,'✿'),[{opacity:0,transform:'scale(.5)'},{opacity:1,transform:'scale(1.1)',offset:.72},{opacity:1,transform:'scale(1)'}],210,t)
   }
  })
  // Keep the finishing drop, impact rings and opened flower visible before revealing the board.
  duration+=180
 }else if(m.length===2){
  const row='LR'.includes(m[0]),sign=('LU'.includes(m[0])?-1:1)*(c.reverse?-1:1)
  duration=660
  const index=row?3*m[1]:Number(m[1]),[sx,sy]=pos(index)
  const guide=document.createElement('span');guide.className='fx-slide-lane';guide.style.cssText='left:'+(row?0:sx)+'px;top:'+(row?sy:0)+'px;width:'+(row?box.width:size)+'px;height:'+(row?size:box.height)+'px';layer.append(guide)
  animate(guide,[{opacity:0},{opacity:.8,offset:.20},{opacity:.7,offset:.75},{opacity:0}],duration)
  function hop(k){return xy(row?k*pitch:0,row?0:k*pitch)}
  function travel(t,origin,finish){
   t.classList.add('fx-slide-tile')
   return animate(t,[{transform:hop(origin)+' scale(1)',offset:0},{transform:hop(origin-sign*.055)+' scale(.95)',offset:.12},{transform:hop(origin+sign*.44)+' scale(.93)',offset:.44},{transform:hop(finish+sign*.055)+' scale(.97)',offset:.80},{transform:hop(finish-sign*.025)+' scale(1.02)',offset:.92},{transform:hop(finish)+' scale(1)',offset:1}],duration)
  }
  for(let j=0;j<3;j++){
   const i=row?3*m[1]+j:3*j+Number(m[1])
   travel(pieces[i],0,sign)
   if(j+sign<0||j+sign>2)travel(piece(i,old[i]),-3*sign,-2*sign)
  }
 }else if(c.reverse){
  duration=240
  old.forEach((v,i)=>{if(v===b.cells[i])return;ring(i,0);animate(piece(i,b.cells[i]),[{transform:'translateY(4px) scale(.85)',opacity:0},{transform:'none',opacity:1}],220);})
 }else{
  const col='ABC'.indexOf(m),hit=old.findIndex((z,i)=>i%3===col&&z==='1'),last=hit<0?col+6:hit
  const fall=170+Math.floor(last/3)*100
  duration=fall+(hit<0?110:240)
  stripe(col,false)
  const drop=piece(col,'');drop.className='rain-bead'
  const side=hit<0?0:(col===2?-2:1)*pitch
  const top=pos(last)[1]
  const frames=[{transform:xy(0,-size),opacity:0},{opacity:1,offset:.15},{transform:xy(0,top),opacity:1,offset:fall/duration},{transform:xy(side,top)+' scale(.4)',opacity:0}]
  animate(drop,frames,duration)
  for(let k=1;k<=2;k++){const d=piece(col,'');d.className='rain-bead';animate(d,[{transform:xy(size*(k===1?-.18:.18),-size),opacity:0},{opacity:.72,offset:.15},{transform:xy(size*(k===1?-.18:.18),top),opacity:0}],Math.max(150,fall-25*k),18*k)}
  ring(last,fall-65);splash(last,fall-60)
  if(hit>=0){ring(hit-(col===2?2:-1),duration-205);animate(pieces[hit],[{opacity:1},{opacity:.4,transform:'scale(.92)'},{opacity:0}],140,Math.max(0,fall-45))}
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
 if(b.win&&!c.reverse){
  animate($('status'),[{transform:'scale(1)'},{transform:'scale(1.08)',color:'#86530a'},{transform:'scale(1)'}],320,duration)
  if(c.first&&db.score[id]){
   try{sessionStorage.setItem(key+'.bloom',id)}catch(e){}
   const badge=document.createElement('div');badge.className='goal-celebration';badge.setAttribute('aria-hidden','true');badge.textContent=id%5===4?'✿ ✿ ✿':'✿';$('board').after(badge)
   const a=animate(badge,[{opacity:0,transform:'translateY(5px) scale(.4)'},{opacity:1,transform:'translateY(-10px) scale(1.2)',offset:.55},{opacity:0,transform:'translateY(-23px) scale(1)'}],700,duration)
   a.onfinish=()=>{badge.remove();a.cancel();animations=animations.filter(x=>x!==a)}
  }
  if(c.points!==balance(db)){pointsCount(c.points,balance(db),duration);animate($('points'),[{transform:'translateY(0)'},{transform:'translateY(-5px)'},{transform:'translateY(0)'}],320,duration)}
 }
}
function gardenBloom(){
 let flower
 try{flower=sessionStorage.getItem(key+'.bloom');sessionStorage.removeItem(key+'.bloom')}catch(e){}
 if(!moving()||flower===null||flower===undefined)return
 const i=Number(flower),g=$('flower-'+i)
 if(!g||!db.score[i])return
 const stem=g.querySelector('.stem'),leaves=g.querySelector('.leaves'),petals=g.querySelector('.petals'),seed=g.querySelector('.seed')
 if(seed)animate(seed,[{opacity:.8,transform:'scale(1.2)'},{opacity:1}],180)
 if(stem)animate(stem,[{transform:'scaleY(.1)'},{transform:'scaleY(1)'}],350,110)
 if(leaves)animate(leaves,[{opacity:0,transform:'scale(.1)'},{opacity:1,transform:'scale(1)'}],290,310)
 if(petals)animate(petals,[{opacity:0,transform:'scale(.16)'},{opacity:.85,transform:'scale(.5)',offset:.4},{opacity:1,transform:'scale(1.13)',offset:.83},{transform:'scale(1)'}],380,480)
}
function watch(){
 if('IntersectionObserver' in window)new IntersectionObserver(([e])=>{
  visible=e.isIntersecting
  document.body.classList.toggle('away',!visible)
  if(!visible)clearFx()
 }).observe(surface)
 if('IntersectionObserver' in window){
  const localWatch=new IntersectionObserver(entries=>{for(const e of entries)e.target.classList.toggle('local-away',!e.isIntersecting)})
  document.querySelectorAll('#home .world,#home nav,.secondary-art,.secondary-flow').forEach(el=>localWatch.observe(el))
 }
 document.addEventListener('visibilitychange',()=>{document.body.classList.toggle('sleep',document.hidden);if(document.hidden)clearFx()})
 for(const event of ['resize','orientationchange','pagehide'])window.addEventListener(event,clearFx)
}

watch()
const preference=matchMedia('(prefers-reduced-motion: reduce)')
function applyMotion(){let off=preference.matches;try{off=off||sessionStorage.getItem(key+'.quiet')==='1'}catch(e){}motion(off);$('motion').disabled=preference.matches;$('motion').title=preference.matches?'Reduced motion is enabled in your device settings.':''}
applyMotion()
preference.onchange=applyMotion
function skipQuietTransition(e){if(document.body.classList.contains('still')||preference.matches||!moving())e.viewTransition?.skipTransition()}
window.addEventListener('pageswap',skipQuietTransition)
window.addEventListener('pagereveal',e=>{let quiet=preference.matches;try{quiet=quiet||sessionStorage.getItem(key+'.quiet')==='1'}catch(err){}if(quiet)e.viewTransition?.skipTransition()})

$('motion').onclick=()=>{if(preference.matches)return;const off=!document.body.classList.contains('still');motion(off);try{sessionStorage.setItem(key+'.quiet',off?'1':'0')}catch(e){}}
window.onpointermove=e=>{if(mode<0&&$('flowers')&&moving()&&e.pointerType==='mouse')$('drop').style.transform='translate('+(e.clientX+8)+'px,'+(e.clientY+10)+'px) rotate(45deg)'}
let priming=true
if($('game')){mode=names.indexOf(document.body.dataset.mode);id=mode*5;draw()}
priming=false
boot()
