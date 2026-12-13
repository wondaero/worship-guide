// Reference sheet coordinates, scaled to the editor's 4 units per mm.
function oliveLayout(){
 const result=churchLayout(),outer=result.pages[0],inner=result.pages[1]
 const clay='#a87d6f',olive='#6f7548',ink='#2b2a28',soft='#f0ebe0',paper='#fbfaf6',white='#ffffff'
 result.name='교회 주보 · 2026-50'
 outer.art='olive.svg'
 outer.bg=inner.bg=paper
 delete inner.art
 for(const o of inner.items){
  if(o.color==='#5b3f7f')o.color=olive
  if(o.color==='#2b2535')o.color=ink
  if(o.color==='#dbcedf')o.color='#e6e0d6'
  if(o.skin==='stars'){o.skin='rounded';o.color=soft}
  if(o.skin==='candle'){
   o.skin='strip';o.fill=o.x===432?olive:clay
   o.text+='   '+({'교회 비전':'VISION','예배 순서':'ORDER','말씀 에세이':'ESSAY'})[o.text]
   o.align='left';o.size=14
  }
 }
 const items=outer.items=[]
 const u=v=>Math.round(v*1.2375)
 function text(value,x,y,w,h,size=10,color=ink,bold=false,align='left',pinned=false){
  const o=txt(value,u(x),u(y),u(w),u(h),size*1.2375,color,bold,align)
  items.push(o)
  return Object.assign(o,{pinned,leading:1.4})
 }
 function panel(x,y,w,h,color=soft){
  items.push({...box(u(x),u(y),u(w),u(h),color),skin:'rounded'})
 }
 function pill(value,x,y,w,h,fill=clay,size=8,strip=false){
  const o=text(value,x,y,w,h,size,white,true,strip?'left':'center')
  return Object.assign(o,{skin:strip?'strip':'pill',fill})
 }
 function head(value,x,y,w,color=clay){pill(value,x,y,w,24,color,11,true)}
 head('예배 안내  WORSHIP',22,32,268)
 const times=[
 ['1부 예배','08:45','본당'],['2부 예배','11:00','본당'],['오후 예배','14:00','본당'],
 ['유치·초등부','11:00','2층 교육관'],['중고등부','11:00','3층 비전홀'],
 ['청년부 모임','13:30','3층 청년실'],['수요 예배','19:30','본당'],
 ['금요 기도회','19:30','본당'],['새벽 기도회','06:00','본당']]
 times.forEach(([a,b,c],i)=>{
  const y=66+i*18.8
  text(a,25,y,105,17,10,ink,true)
  text(b,132,y,56,17,10,clay,true,'center')
  text(c,191,y,97,17,10,ink,false,'right')
  panel(23,y+16,266,1,'#efede8')
 })
 head('다음주 섬김안내  NOTICE',22,287,268)
 ;[['예배 안내','최OO 집사'],['대표 기도','이OO 권사'],['봉헌 위원','정OO 집사'],['청소 관리','2목장']].forEach(([a,b],i)=>{
  const x=22+i%2*136,y=320+Math.floor(i/2)*45
  panel(x,y,132,40)
  pill(a,x+45,y+5,42,13)
  text(b,x+4,y+21,124,17,10,ink,true,'center',true)
 })
 head('청소 안내  SERVICE',22,478,268)
 panel(22,512,268,18,clay)
 ;[['구역','담당'],['본당','1목장'],['2층 로비','2목장'],['교육관','청년부'],['식당·주방','여전도회']].forEach((row,i)=>{
  const y=512+i*20.6
  if(i)panel(22,y,268,19)
  row.forEach((v,j)=>text(v,23+j*134,y+2,132,16,9.5,i?ink:white,true,'center',!!(i&&j)))
 })
 head('교회소식  ANNOUNCEMENT',336,32,278,olive)
 ;[['교회 비전 프로젝트',67],['교회 사역 및 모임 안내',125]].forEach(([v,y],i)=>{
  pill(String(i+1),336,y+2,13,13,clay,9)
  text(v,353,y,260,17,10,ink,true,'left',true)
 })
 text('“우리 교회가 다음 세대까지 생명으로 이어지기를” 함께 기도합니다.',352,85,260,35,10,ink,false,'left',true)
 text('1. 아픈 지체들의 온전한 회복을 위해 한마음으로 기도해 주세요.\n2. 다음 세대 교회학교를 섬길 교사를 모집합니다. (문의: 교육부)\n3. 청소년부 겨울 단기선교가 1월 중 진행됩니다.\n    기도 및 후원 문의: 사무실\n4. 다음 주일 오후 예배 후 각 기관 정기총회가 있습니다.\n5. 성탄 축하 예배가 12월 25일(금) 오전 10시에 본당에서 드려집니다.',352,144,260,144,9.6,ink,false,'left',true).leading=1.6
 panel(381,299,162,104)
 items.at(-1).skin='photoSlot'
 head('헌금 계좌 안내  OFFERING',336,510,278)
 ;['십일조·감사 (우리)','선교헌금 (국민)','다음세대 (신한)'].forEach((v,i)=>{
  const y=543+i*19
  panel(336,y,278,18)
  text(v,341,y+2,100,15,9.4,olive,true)
  text('0000-000-000000',444,y+2,106,15,9)
  text('샘플교회',551,y+2,59,15,9,ink,false,'right')
 })
 pill('2026-50',663,34,48,15,olive).role='issue'
 pill('2026.12.13',874,34,60,15).role='date'
 const center=(v,y,h,size,color=ink,bold=false,pin=false)=>text(v,650,y,296,h,size,color,bold,'center',pin)
 center('2026 하나님의 부르심',142,36,22,ink,true).font='Brush'
 center('공의를 심고 인애를 거두라. 마침내',185,20,10,clay)
 center('여호와께서 오사 공의를\n비처럼 너희에게 내리시리라',249,100,27,olive,true,true).font='Brush'
 center('호세아 10장 12절',367,20,10,ink,false,true)
 center('기 독 교 한 국 O O 회',422,14,8,'#77736d')
 center('샘 플 교 회',434,25,16,ink,true)
 ;['담임목사','교육전도사'].forEach((v,i)=>{
  pill(v,736,463+i*14,38,11,clay,7)
  text((i?'김':'홍')+'OO 010-0000-0000',776,462+i*14,108,14,9)
 })
 center('서울특별시 OO구 OO로 00',491,14,8.5,'#605d57')
 center('www.example.org · FAX 02-000-0000',506,15,8.5,'#605d57')
 ;[['유튜브','https://www.youtube.com/'],['모바일 주보','https://wondaero.github.io/worship-guide/']].forEach(([v,url],i)=>{
  const x=718+i*101
  items.push({...box(u(x),u(563),74,74,'','image'),url,src:qrSource(url)})
  pill(v,x+(i?3:12),627,i?54:36,13,i?clay:olive)
 })
 return result
}
function qrSource(url){
 const code=qrcode(0,'M')
 code.addData(url)
 code.make()
 return code.createDataURL(5,15)
}
