const $ = id => document.getElementById(id)
const icons = {
 undo:'M9 5L3 11l6 6M3 11h11q7 0 7 9',redo:'M15 5l6 6-6 6M21 11H10q-7 0-7 9',
 eye:'M2 12Q12 -3 22 12Q12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 print:'M6 9V3h12v6M6 17H2V9h20v8h-4M6 14h12v7H6Z',
 text:'M4 7V4h16v3M12 4v16M8 20h8',rect:'M3 4h18v16H3Z',line:'M4 20L20 4',
 circle:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
 image:'M3 3h18v18H3ZM3 17l6-6 4 4 3-3 5 5M15 8h.1'
}
function icon(type){
 return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8"><path d="'+icons[type]+'"/></svg>'
}
document.querySelectorAll('[data-icon]').forEach(b=>b.innerHTML=icon(b.dataset.icon)+b.innerHTML)
const green='#204d49', gold='#a57840', ink='#344846'
const serif='"Noto Serif CJK KR","Batang",serif'
const sans='Arial,"Noto Sans CJK KR",sans-serif'
function txt(text,x,y,w,h,size=18,color=ink,bold=false,align='left',font=sans){
 return {type:'text',text,x,y,w,h,size,color,bold,align,font}
}
function box(x,y,w,h,color,type='rect'){return {type,x,y,w,h,color}}
function column(x,en,title,rows){
 const a=x+36
 const items=[txt(en,a,52,330,26,14,gold,true),txt(title,a,86,330,72,36,green,true,'left',serif),box(a,165,324,3,green,'line')]
 rows.forEach(([heading,body],i)=>{
  const y=196+i*134
  items.push(txt(heading,a,y,324,38,21,green,true),txt(body,a,y+39,324,75,17))
  if(i<3)items.push(box(a,y+112,324,1,'#d5dcd6','line'))
 })
 items.push(box(a,746,324,1,green,'line'),txt('새봄교회    /    SAEBOM CHURCH',a,768,324,38,14,green,true))
 return items
}
function sample(){
 return {name:'12월 둘째 주 주보',pages:[
 {bg:'#fffef9',items:[
 box(0,0,396,840,'#edf3ef'),
 ...column(0,'W O R S H I P    /    0 1','예배 안내',[
 ['주일 예배','1부   오전 9:00      2부   오전 11:00\n본당 2층'],
 ['다음 세대','유치부 · 초등부     오전 11:00\n중고등부               오전 9:00'],
 ['주중 모임','수요 예배               오후 7:30\n새벽 기도회           오전 5:30'],
 ['오시는 길','서울시 새봄구 소망로 12\n새봄역 3번 출구에서 도보 5분']]),
 ...column(396,'N E W S    /    0 2','교회 소식',[
 ['01    환영합니다','처음 오신 분들은 예배 후 1층\n새가족실로 방문해 주세요.'],
 ['02    성탄 찬양 연습','오늘 오후 2시, 본당에서 성탄절\n찬양 연습이 있습니다.'],
 ['03    사랑의 나눔','이웃을 위한 겨울 물품을 모읍니다.\n12월 20일까지 사무실로 보내주세요.'],
 ['04    공동체 모임','셀 모임은 주일 예배 후 각 모임방에서\n진행합니다.']]),
 {...box(792,0,396,840,'','image'),src:'dawn.svg'},
 txt('S U N D A Y    B U L L E T I N',808,143,364,34,15,green,true,'center'),
 txt('주일예배',802,185,376,109,61,green,true,'center',serif),
 txt('2026. 12. 13     |     제 50호',810,306,360,42,18,green,false,'center'),
 txt('새봄교회',806,714,368,54,27,'#ffffff',true,'center',serif),
 txt('S A E B O M   C H U R C H',806,770,368,36,13,'#e7eee9',false,'center')
 ]},
 {bg:'#fffef9',items:[
 ...column(0,'V I S I O N','교회 비전',[['우리의 고백','사랑으로 함께 걷는 공동체'],['예배','마음을 다해 하나님께 예배합니다.'],['교제','서로의 삶을 나누며 기도합니다.'],['섬김','도움이 필요한 이웃과 함께합니다.']]),
 ...column(396,'S E R V I C E','예배 순서',[['예배로의 부름','묵도 · 기원 · 사도신경'],['찬양과 기도','찬송가 115장\n대표 기도'],['말씀 선포','누가복음 2:8–14\n평화의 소식'],['파송','봉헌 · 교회 소식 · 축도']]),
 ...column(792,'S E R M O N','말씀 묵상',[['평화의 소식','누가복음 2:8–14'],['묵상 질문','이번 주에 평화를 전하고 싶은 사람은\n누구인가요?'],['나의 다짐',''],['함께 기도해요','']])
 ]}]}
}
const key='codex-bulletin-studio.v1'
let weekly=false,pinsOnly=false
let doc=oliveLayout(), page=0, selected=doc.pages[0].items.length-4, zoom=1, manual=null
try{const data=localStorage.getItem(key); if(data){doc=JSON.parse(data);selected=-1}}catch{}
const current=()=>doc.pages[page], list=()=>current().items, item=()=>list()[selected]
const past=[],future=[]
function snapshot(){return {doc:{...doc,pages:doc.pages.map(p=>({...p,items:p.items.map(o=>({...o}))}))},page,selected}}
function remember(){
 past.push(snapshot())
 if(past.length>45)past.shift()
 future.length=0
}
let pendingSave
function save(){
 clearTimeout(pendingSave)
 $('status').textContent='저장 중…'
 pendingSave=setTimeout(flush,250)
}
function flush(){
 if(!pendingSave)return
 clearTimeout(pendingSave)
 pendingSave=null
 try{localStorage.setItem(key,JSON.stringify(doc));$('status').textContent='✓  자동 저장됨'}
 catch{$('status').textContent='저장 실패 · 용량 확인'}
}
window.addEventListener('pagehide',flush)
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
function historyStep(from,to){
 if(!from.length)return
 to.push(snapshot())
 ;({doc,page,selected}=from.pop())
 doc.weekly=weekly
 render()
}
$('undo').onclick=()=>historyStep(past,future)
$('redo').onclick=()=>historyStep(future,past)
$('name').onchange=e=>{remember();doc.name=e.target.value;render()}
function style(node,o){
 Object.assign(node.style,{left:o.x+'px',top:o.y+'px',width:o.w+'px',height:o.h+'px',
 lineHeight:o.fill?o.h+'px':o.leading||'',
 background:o.fill?o.fill:o.type==='text'||o.type==='image'?'transparent':o.color,
 borderRadius:o.type==='circle'?'50%':'0',color:o.color,fontSize:o.size+'px',
 fontWeight:o.bold?700:400,fontFamily:o.font,textAlign:o.align})
}
function paint(sheet,p,edit=false){
 sheet.replaceChildren()
 sheet.style.background=p.bg
 if(p.art)sheet.style.backgroundImage="url("+p.art+")"
 p.items.forEach((o,i)=>{
  const n=document.createElement('div')
  n.className='item'+(o.skin?' '+o.skin:'')
  style(n,o)
  if(o.type==='text')n.textContent=o.text
  if(o.type==='image'){const img=new Image();img.src=o.src;n.append(img)}
  if(edit&&weekly&&o.type==='text'){
   n.classList.add('editable')
   n.onclick=()=>{
    if(!$('weekly-'+i)){
     pinsOnly=false
     weeklyFields()
    }
    const input=$('weekly-'+i)
    input.focus()
    input.scrollIntoView({block:'nearest'})
    input.select()
   }
  }
  if(edit&&!weekly){
   if(o.skin==='photoSlot'){n.title="두 번 클릭해 사진 넣기";n.ondblclick=()=>$('file').click()}
   n.onpointerdown=e=>{if(!n.isContentEditable)drag(e,i,n,false)}
   if(o.type==='text')n.ondblclick=()=>{
    n.contentEditable='plaintext-only';n.focus()
    n.onblur=()=>{
     if(o.text!==n.innerText){remember();o.text=n.innerText}
     n.removeAttribute('contenteditable')
     syncItem(i)
     if(selected===i && $('props').querySelector('textarea'))$('props').querySelector('textarea').value=o.text
    }
   }
  }
  sheet.append(n)
 })
 if(edit&&$('fold').checked)for(const x of (p.folds??[396,792])){
  const g=document.createElement('div');g.className='guide';g.style.left=x+'px';sheet.append(g)
 }
 if(edit)mark()
}
function mark(){
 $('paper').querySelector('.selected')?.classList.remove('selected')
 $('paper').querySelector('.handle')?.remove()
 const o=item()
 if(!o)return
 const n=$('paper').children[selected]
 n.classList.add('selected')
 const h=document.createElement('div')
 h.className='handle'
 positionHandle(h,o)
 h.onpointerdown=e=>drag(e,selected,n,true)
 $('paper').append(h)
}
function positionHandle(h,o){
 h.style.left=Math.min(1172,o.x+o.w-8)+'px'
 h.style.top=Math.min(824,o.y+o.h-8)+'px'
}
function clamp(v,max,min=0){return Math.max(min,Math.min(max,Math.round(v)))}
let dragging=false
function drag(e,i,n,resize){
 if(e.button!==0||dragging)return
 dragging=true
 if(selected!==i)selectItem(i)
 const o=item(),start={...o}
 let moved=false,frame=0
 const handle=$('paper').querySelector('.handle')
 function draw(){
  frame=0
  if(resize)style(n,o)
  else n.style.transform='translate('+(o.x-start.x)+'px,'+(o.y-start.y)+'px)'
  positionHandle(handle,o)
 }
 function move(ev){
  if(ev.pointerId!==e.pointerId)return
  const dx=(ev.clientX-e.clientX)/zoom,dy=(ev.clientY-e.clientY)/zoom
  if(!moved&&Math.hypot(dx,dy)<3)return
  if(!moved){remember();moved=true}
  if(resize){
   o.w=clamp(start.w+dx,1188-o.x,8)
   o.h=clamp(start.h+dy,840-o.y,1)
  }else{
   o.x=clamp(start.x+dx,1188-o.w)
   o.y=clamp(start.y+dy,840-o.h)
  }
  if(!frame)frame=requestAnimationFrame(draw)
 }
 function end(ev){
  if(ev.type!=='blur'&&ev.pointerId!==e.pointerId)return
  window.removeEventListener('blur',end)
  dragging=false
  window.removeEventListener('pointermove',move)
  window.removeEventListener('pointerup',end)
  window.removeEventListener('pointercancel',end)
  if(moved){
   cancelAnimationFrame(frame)
   n.style.transform=''
   syncItem(i)
   positionHandle(handle,o)
   syncFields()
  }
 }
 window.addEventListener('blur',end)
 window.addEventListener('pointermove',move)
 window.addEventListener('pointerup',end)
 window.addEventListener('pointercancel',end)
}
function miniature(parent,p,width){
 const sheet=document.createElement('div')
 sheet.className='sheet'
 sheet.style.transform='scale('+width/1188+')'
 parent.style.height=width*840/1188+'px'
 paint(sheet,p)
 parent.replaceChildren(sheet)
}
const labels={text:'텍스트',image:'이미지',rect:'사각형',line:'선',circle:'원'}
function selectItem(i){
 $('layers').querySelector('.active')?.classList.remove('active')
 selected=i
 if(i>=0)$('layers').children[list().length-1-i].classList.add('active')
 mark()
 properties()
}
function syncFields(){
 for(const k of ['x','y','w','h'])$('props').querySelector('[data-key='+k+']').value=item()[k]
}
// Canvas and thumbnail share document order. The layer list is reversed.
function syncItem(i){
 const o=list()[i]
 const layer=$('layers').children[list().length-1-i]
 const mini=$('pages').children[page].querySelector('.sheet')
 for(const node of [$('paper').children[i],mini.children[i]]){
  style(node,o)
  if(o.type==='text'&&node.textContent!==o.text)node.textContent=o.text
 }
 if(o.type==='text')layer.lastChild.textContent=o.text.split('\n')[0]||labels.text
 $('undo').disabled=!past.length
 $('redo').disabled=!future.length
 save()
}
function panels(){
 $('undo').disabled=!past.length
 $('redo').disabled=!future.length
 $('pages').replaceChildren()
 doc.pages.forEach((p,i)=>{
  const b=document.createElement('button')
  const t=document.createElement('div');t.className='thumb'
  b.append(t,i?'02   안쪽':'01   겉면')
  b.classList.toggle('active',page===i)
  b.onclick=()=>{page=i;selected=-1;render()}
  $('pages').append(b)
  miniature(t,p,t.clientWidth)
 })
 $('layers').replaceChildren()
 list().forEach((o,i)=>{
  const b=document.createElement('button')
  b.innerHTML=icon(o.type)
  b.append(o.text?.split('\n')[0]||labels[o.type])
  b.classList.toggle('active',i===selected)
  b.onclick=()=>{selectItem(i)}
  $('layers').prepend(b)
 })
 properties()
}
function field(label,k,type='number'){
 return '<label>'+label+'<input data-key="'+k+'" type="'+type+'"></label>'
}
function update(change){
 remember();change();render()
}
function properties(){
 if(weekly)return weeklyFields()
 const o=item(),p=$('props')
 p.innerHTML='<h3>디자인</h3>'+field('페이지 배경','bg','color')+'<hr>'
 p.querySelector('input').value=current().bg
 p.querySelector('input').onchange=e=>update(()=>current().bg=e.target.value)
 if(!o){
  p.insertAdjacentHTML('beforeend','<h3>요소 편집</h3><p>캔버스에서 요소를 선택하세요.</p><small>드래그로 위치를 옮기고, 오른쪽 아래 손잡이로 크기를 조절하세요.<br><br>텍스트를 두 번 클릭하면 직접 편집할 수 있습니다.</small>')
  return
 }
 p.insertAdjacentHTML('beforeend','<h3>'+labels[o.type]+'</h3>'+
 (o.type==='text'?`
 <textarea aria-label="텍스트 내용" rows="3" data-key="text"></textarea>
 <div class="row"><label>글꼴<select data-key="font"><option>명조</option><option>고딕</option><option value="Brush">나눔 붓글씨</option></select></label>
 ${field('크기','size')}</div>
 <div class="row"><button id="bold"><b>B</b></button><button id="left">왼쪽</button><button id="center">중앙</button><button id="right">오른쪽</button></div>`:'')+
 (o.type==='image'?'':field('색상','color','color'))+
 '<hr><h3>위치 및 크기</h3><div class="row">'+field('X','x')+field('Y','y')+'</div><div class="row">'+field('너비','w')+field('높이','h')+'</div>'+
 '<div class="row"><button id="up">맨 앞으로</button><button id="down">맨 뒤로</button></div><div class="row"><button id="copy">복제</button><button id="delete">삭제</button></div>')
 if(o.url){
  const btn=document.createElement('button')
  btn.textContent='QR 연결 주소 변경'
  btn.onclick=()=>{
   const value=prompt('인쇄 전에 실제 연결할 HTTPS 주소를 확인하세요.',o.url)
   if(!value)return
   try{
    const url=new URL(value)
    if(url.protocol!=='https:'||url.href.length>500)throw Error()
    const src=qrSource(url.href)
    update(()=>Object.assign(o,{url:url.href,src}))
   }catch{alert('500자 이내의 HTTPS 주소를 입력하세요.')}
  }
  p.querySelector('hr').after(btn)
 }
 if(o.type==='text'){
  const opts=p.querySelector('select').options
  opts[0].value=serif;opts[1].value=sans
  for(const k of ['bold','left','center','right']){
   $(k).classList.toggle('active',k==='bold'?o.bold:o.align===k)
   $(k).onclick=()=>{
    remember()
    if(k==='bold')o.bold=!o.bold
    else o.align=k
    syncItem(selected)
    properties()
   }
  }
 }
 for(const input of p.querySelectorAll('[data-key]:not([data-key=bg])')){
  const k=input.dataset.key
  input.value=o[k]
  input.oninput=()=>{
   if(input.type==='number'&&!input.value)return
   if(!input.dataset.changed){remember();input.dataset.changed='1'}
   const limits={size:[220,5],x:[1188-o.w,0],y:[840-o.h,0],w:[1188-o.x,8],h:[840-o.y,1]}
   o[k]=limits[k]?clamp(+input.value,...limits[k]):input.value
   syncItem(selected)
   if(limits[k])positionHandle($('paper').querySelector('.handle'),o)
  }
  input.onblur=()=>{input.value=o[k];delete input.dataset.changed}
 }
 $('copy').onclick=duplicate
 $('delete').onclick=remove
 for(const k of ['up','down'])$(k).onclick=()=>update(()=>{
  list().splice(selected,1)
  if(k==='up'){list().push(o);selected=list().length-1}
  else{list().unshift(o);selected=0}
 })
}
function render(){
 $('themes').hidden=!!doc.churchLayout
 for(const b of document.querySelectorAll('[data-theme]')){
  b.classList.toggle('active',Number(b.dataset.theme)===(doc.theme??0))
 }
 $('name').value=doc.name
 paint($('paper'),current(),true)
 panels();save()
}
function add(o){update(()=>{list().push(o);selected=list().length-1})}
function duplicate(){
 if(!item())return
 const o={...item()}
 o.x=Math.min(o.x+20,1188-o.w);o.y=Math.min(o.y+20,840-o.h)
 add(o)
}
function remove(){if(item())update(()=>{list().splice(selected,1);selected=-1})}
$('text').onclick=()=>add(txt('새 텍스트',440,353,300,90,33,green,true))
$('rect').onclick=()=>add(box(480,340,228,160,'#b6d8ce'))
$('circle').onclick=()=>add(box(504,330,180,180,'#edc787','circle'))
$('line').onclick=()=>add(box(440,420,308,4,green,'line'))
$('image').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 try{
  const img=await createImageBitmap(file)
  const c=document.createElement('canvas')
  const scale=Math.min(1,1600/Math.max(img.width,img.height))
  c.width=Math.max(1,img.width*scale);c.height=Math.max(1,img.height*scale)
  c.getContext('2d').drawImage(img,0,0,c.width,c.height)
  const r=400/Math.max(c.width,c.height)
  if(item()?.skin==='photoSlot'){
   const src=c.toDataURL('image/webp',.88)
   update(()=>Object.assign(item(),{type:'image',skin:'',src}))
   return
  }
  add({...box(394,220,Math.max(8,Math.round(c.width*r)),Math.max(1,Math.round(c.height*r)),'','image'),src:c.toDataURL('image/webp',.88)})
 }catch{alert('이미지를 열 수 없습니다. JPG 또는 PNG 파일을 선택하세요.')}
}
$('paper').onpointerdown=e=>{if(!weekly&&e.target===$('paper')){selectItem(-1)}}
$('fold').onchange=()=>paint($('paper'),current(),true)
function fit(){
 zoom=manual??Math.max(.1,Math.min(($('view').clientWidth-54)/1188,($('view').clientHeight-54)/840))
 $('frame').style.width=1188*zoom+'px'
 $('frame').style.height=840*zoom+'px'
 $('frame').style.flexShrink=0
 $('paper').style.transform='scale('+zoom+')'
 $('fit').textContent=Math.round(zoom*100)+'%'
}
$('plus').onclick=()=>{manual=Math.min(2,zoom+.1);fit()}
$('minus').onclick=()=>{manual=Math.max(.15,zoom-.1);fit()}
$('fit').onclick=()=>{manual=null;fit()}
window.onresize=()=>{
 fit()
 for(const [i,t] of [...document.querySelectorAll('.thumb')].entries()){
  miniature(t,doc.pages[i],t.clientWidth)
 }
}
$('preview').onclick=()=>{
 const w=Math.min(innerWidth*.88,innerHeight*1.13)
 miniature($('proof'),current(),w)
 $('proof').style.width=w+'px'
 $('previewDialog').showModal()
}
$('close').onclick=()=>$('previewDialog').close()
window.onbeforeprint=()=>{
 $('output').replaceChildren()
 for(const p of doc.pages){
  const wrap=document.createElement('div'),sheet=document.createElement('div')
  wrap.className='printpage';sheet.className='sheet'
  paint(sheet,p);wrap.append(sheet);$('output').append(wrap)
 }
}
$('print').onclick=()=>window.print()
window.onkeydown=e=>{
 if(dragging||weekly||$('shelf').open)return
 if(e.target.matches('input,textarea,select,[contenteditable]')||$('previewDialog').open)return
 const k=e.key.toLowerCase()
 if(e.metaKey||e.ctrlKey){
  if(k==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click()}
  if(k==='d'){e.preventDefault();duplicate()}
  return
 }
 if(k==='delete'||k==='backspace')remove()
 if(k==='escape'){selectItem(-1)}
 const dir={arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]}[k]
 if(dir&&item()){
  e.preventDefault()
  remember()
  const o=item(),step=e.shiftKey?10:1
  o.x=clamp(o.x+step*dir[0],1188-o.w)
  o.y=clamp(o.y+step*dir[1],840-o.h)
  syncItem(selected)
  syncFields()
  positionHandle($('paper').querySelector('.handle'),o)
 }
}
setWeekly(!!doc.weekly)

// Archives are immutable. Keep image data out of the localStorage draft quota.
function archiveRequest(action){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('codex-bulletins',1)
  open.onupgradeneeded=()=>open.result.createObjectStore('issues',{autoIncrement:true})
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
   const db=open.result
   const tx=db.transaction('issues','readwrite')
   const request=action(tx.objectStore('issues'))
   tx.oncomplete=()=>{db.close();resolve(request.result)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
let switching=false
async function startIssue(source,weeklyMode){
 if(switching)return
 switching=true
 try{
  const next=structuredClone(source)
  next.weekly=weeklyMode
  next.name=$('nextName').value.trim()||source.name+' 사본'
  await archiveRequest(store=>store.add({doc,date:new Date().toLocaleString('ko-KR')}))
  // Verify the new draft fits before replacing the live editor.
  localStorage.setItem(key,JSON.stringify(next))
  doc=next
  past.length=future.length=0
  page=0
  $('shelf').close()
  setWeekly(weeklyMode)
 }catch{
  $('notice').textContent='저장 공간 또는 브라우저 권한을 확인하세요. 기존 주보는 그대로 유지됩니다.'
 }finally{switching=false}
}
function startTemplate(next){
 $('nextName').value=next.name
 startIssue(next,false)
}
$('churchNew').onclick=()=>startTemplate(oliveLayout())
$('adventNew').onclick=()=>startTemplate(churchLayout())
$('classicNew').onclick=()=>startTemplate(sample())
$('fork').onclick=()=>startIssue(doc,true)
$('blank').onclick=()=>startIssue({name:'새 주보',pages:[0,1].map(()=>({bg:'#ffffff',items:[]}))},false)
$('library').onclick=async()=>{
 $('nextName').value=doc.name+' 사본'
 $('notice').textContent='보관한 주보를 불러오는 중…'
 $('archives').replaceChildren()
 const next=upcoming()
 $('nextWeek').hidden=!next
 if(next)$('nextWeek').textContent='다음 주 사본 만들기  ·  '+next.text
 $('shelf').showModal()
 try{
  const entries=await archiveRequest(store=>store.getAll())
  $('notice').textContent=entries.length?'':'아직 보관한 주보가 없습니다.'
  for(const entry of entries.reverse()){
   const row=document.createElement('div')
   row.className='row'
   row.innerHTML='<span class="grow"></span><small></small><button>이 디자인으로 시작</button>'
   row.children[0].textContent=entry.doc.name
   row.children[1].textContent=entry.date
   row.lastChild.onclick=()=>startIssue(entry.doc,true)
   $('archives').append(row)
  }
 }catch{$('notice').textContent='이 브라우저에서 보관함을 열 수 없습니다.'}
}
function setWeekly(on){
 doc.weekly=weekly=on
 selected=-1
 document.body.classList.toggle('weekly',on)
 $('weekly').textContent=on?'디자인 편집으로 돌아가기':'문구 편집'
 render()
 fit()
}
$('weekly').onclick=()=>setWeekly(!weekly)
function weeklyFields(){
 const panel=$('props')
 panel.innerHTML='<h3>문구 편집</h3><small>배치가 잠겨 있습니다. 빨간 테두리는 글이 칸을 넘었다는 뜻입니다.</small>'
 const fields=list().map((o,i)=>({o,i})).filter(({o})=>o.type==='text')
 const pinned=fields.filter(({o})=>o.pinned)
 const filter=document.createElement('button')
 filter.textContent=pinsOnly?'전체 문구 보기':'★ 매주 수정할 문구만 보기 ('+pinned.length+')'
 filter.disabled=!pinsOnly&&!pinned.length
 filter.classList.toggle('active',pinsOnly)
 filter.onclick=()=>{pinsOnly=!pinsOnly;weeklyFields()}
 panel.append(filter)
 if(pinsOnly&&!pinned.length)panel.append('이 면에 표시한 문구가 없습니다.')
 const [first,second]=current().folds??[396,792]
 const columnOf=o=>o.x<first?0:o.x<second?1:2
 fields.sort((a,b)=>columnOf(a.o)-columnOf(b.o)||a.o.y-b.o.y)
 let col=-1
 for(const {o,i} of fields){
  if(pinsOnly&&!o.pinned)continue
  const c=columnOf(o)
  if(c!==col){
   col=c
   const title=document.createElement('h3')
   title.textContent=['왼쪽','가운데','오른쪽'][c]+' 칸'
   panel.append(title)
  }
  const el=document.createElement('textarea')
  el.id='weekly-'+i
  el.setAttribute('aria-label','문구 '+(i+1))
  el.value=o.text
  el.rows=Math.min(7,Math.max(1,o.text.split('\n').length,Math.ceil(o.text.length/13)))
  el.onfocus=()=>{selected=i;mark();el.dataset.changed=''}
  el.oninput=()=>{
   if(!el.dataset.changed){remember();el.dataset.changed='1'}
   o.text=el.value
   syncItem(i)
   checkFit(i,el)
  }
  const entry=document.createElement('div')
  entry.className='weekly-entry'
  const pin=document.createElement('button')
  pin.className='pin'+(o.pinned?' active':'')
  pin.textContent=o.pinned?'★ 매주 수정':'☆ 매주 수정'
  pin.setAttribute('aria-pressed',String(!!o.pinned))
  pin.onclick=()=>{
   const scroll=panel.scrollTop
   update(()=>{o.pinned=!o.pinned})
   panel.scrollTop=scroll
  }
  entry.append(pin,el)
  panel.append(entry)
 }
 for(const {i} of fields)if($('weekly-'+i))checkFit(i,$('weekly-'+i))
}
function checkFit(i,el){
 const n=$('paper').children[i]
 el.classList.toggle('overflow',n.scrollHeight>n.clientHeight||n.scrollWidth>n.clientWidth)
}

// Only replace stock artwork and palette entries. Custom photos keep their source.
const palettes=[
 ['dawn.svg',green,gold,ink,'#edf3ef','#fffef9','#d5dcd6'],
 ['advent.svg','#823636','#986230','#293e38','#f4ebe0','#fffbf2','#decabb'],
 ['spring.svg','#733958','#a95c65','#493444','#faedef','#fffafa','#e8ced9']
]
for(const button of document.querySelectorAll('[data-theme]')){
 button.onclick=()=>{
  const theme=Number(button.dataset.theme)
  if(theme===(doc.theme??0))return
  update(()=>{
   const before=palettes[doc.theme??0],after=palettes[theme]
   const replace=value=>after[before.indexOf(value)]??value
   for(const p of doc.pages){
    p.bg=replace(p.bg)
    for(const o of p.items){
     if(o.type==='image'){
      if(o.src===before[0])o.src=after[0]
     }else o.color=replace(o.color)
    }
   }
   doc.theme=theme
  })
 }
}
$('safe').onchange=()=>$('paper').classList.toggle('safe',$('safe').checked)

// Only recognize a standalone cover issue line. Never modify event dates in prose.
function upcoming(){
 const pattern=/^(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})(\s*\|\s*제\s*)(\d+)호$/
 const entries=doc.pages[0].items
 const coverDate=entries.findIndex(o=>o.role==='date')
 const issue=entries.findIndex(o=>o.role==='issue')
 if(coverDate>=0&&issue>=0){
  const date=entries[coverDate].text.replaceAll('.','-')
  const d=new Date(date+'T00:00:00Z')
  const number=entries[issue].text.match(/^([0-9]{4})-([0-9]+)$/)
  if(!number||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date)return null
  d.setUTCDate(d.getUTCDate()+7)
  const year=String(d.getUTCFullYear())
  const label=d.toISOString().slice(0,10).replaceAll('-','.')
  const code=year+'-'+String(year===number[1]?Number(number[2])+1:1).padStart(2,'0')
  return {index:coverDate,label,text:label,issue,code}
 }
 const index=doc.pages[0].items.findIndex(o=>o.type==='text'&&pattern.test(o.text))
 if(index<0)return null
 const [,year,month,day,divider,number]=doc.pages[0].items[index].text.match(pattern)
 const date=new Date(Date.UTC(+year,month-1,+day))
 if(date.getUTCMonth()!==month-1||date.getUTCDate()!==+day)return null
 date.setUTCDate(date.getUTCDate()+7)
 const label=date.toISOString().slice(0,10).replaceAll('-','. ')
 return {index,label,text:label+divider+(Number(number)+1)+'호'}
}
$('nextWeek').onclick=()=>{
 const next=upcoming()
 if(!next)return
 const copy=structuredClone(doc)
 copy.pages[0].items[next.index].text=next.text
 if(next.code)copy.pages[0].items[next.issue].text=next.code
 $('nextName').value=next.label+' 주보'
 startIssue(copy,true)
}
