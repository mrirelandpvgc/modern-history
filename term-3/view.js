'use strict';
const $=id=>document.getElementById(id)
let guide,key,token,shown=0,wanted=1,serial=0,currentImage
const cache=new Map(), encoding=new TextEncoder()
function notice(message,busy=false,retry=false){
 $('status').hidden=!message
 $('status').classList.toggle('busy',busy)
 $('message').textContent=message
 $('retry').hidden=!retry
}
async function getData(file){
 const r=await fetch(file+'?edition=2027-modern-skills',{credentials:'omit',referrerPolicy:'no-referrer'})
 if(!r.ok) throw Error('Unavailable')
 const v=new Uint8Array(await r.arrayBuffer())
 return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:v.slice(0,12),additionalData:encoding.encode(file)},key,v.subarray(12)))
}
function group(index){
 if(!cache.has(index)){
  if(cache.size>=3) cache.delete(cache.keys().next().value)
  const promise=getData(index+'.bin').catch(e=>{if(cache.get(index)===promise)cache.delete(index);throw e})
  cache.set(index,promise)
 }
 return cache.get(index)
}
function source(url,description){
 const a=document.createElement('a')
 a.href=url
 a.target='_blank'
 a.rel='noopener noreferrer'
 a.title=description
 a.setAttribute('aria-label',description)
 return a
}
function setText(n,record){
 $('textTitle').textContent='Slide '+n
 $('body').replaceChildren()
 const lines=new Set()
 function line(t,tag='p'){
  const item=document.createElement(tag)
  item.textContent=t
  $('body').append(item)
  return item
 }
 for(const [index,t] of record.text.entries()){
  if(!t.trim())continue
  line(t,index===1?'h3':'p')
  lines.add(t.trim())
 }
 for(const alt of record.alt)if(!lines.has(alt.trim()))line(alt)
 const seen=new Set()
 for(const [url,title]of record.links){
  if(seen.has(url))continue
  if(!seen.size)line('Sources','h3')
  const a=source(url,title)
  a.textContent=title||new URL(url).hostname
  line('').append(a)
  seen.add(url)
 }
}
async function show(n){
 if(!guide||!Number.isInteger(n)||n<1||n>guide.slides.length){$('number').value=shown||1;return}
 wanted=n
 const turn=++serial
 const entry=guide.slides[n-1],index=Math.floor((n-1)/guide.step)
 let url
 const indicator=setTimeout(()=>{if(turn===serial)notice('Opening slide '+n+'…',true)},350)
 try{
  const data=await group(index)
  if(turn!==serial)return
  url=URL.createObjectURL(new Blob([data.subarray(entry.start,entry.start+entry.size)],{type:'image/png'}))
  const prepared=new Image()
  prepared.src=url
  await prepared.decode()
  if(turn!==serial){URL.revokeObjectURL(url);return}
  const caption='Slide '+n+' of '+guide.slides.length+'. '+entry.text[1]
  $('slide').alt=caption
  $('slide').src=url
  if(currentImage)URL.revokeObjectURL(currentImage)
  currentImage=url
  $('sources').replaceChildren()
  for(const [link,title,rect] of entry.links){
   const a=source(link,title)
   ;['left','top','width','height'].forEach((key,j)=>a.style[key]=rect[j]+'%')
   $('sources').append(a)
  }
  shown=n
  $('number').value=n
  $('jump').value=guide.chapters.filter(([start])=>start<=n).at(-1)[0]
  $('back').disabled=n===1
  $('next').disabled=n===guide.slides.length
  setText(n,entry)
  $('spoken').textContent=caption
  document.title='Slide '+n+' · The Cold War and Vietnam | Term 3'
  const ending='#'+token+(n===1?'':'.'+n)
  history.replaceState(null,'','?edition=2027'+ending)
  $('viewer').hidden=false
  notice('')
  if(n%guide.step===0&&n<guide.slides.length&&!navigator.connection?.saveData)group(index+1).catch(()=>{})
 }catch(e){
  if(turn!==serial)return
  $('viewer').hidden=true
  notice('Slide '+n+' could not load. Check your connection and try again.',false,true)
 }finally{clearTimeout(indicator)}
}
function move(step){if(guide)show(Math.min(guide.slides.length,Math.max(1,wanted+step)))}
$('back').onclick=()=>move(-1)
$('next').onclick=()=>move(1)
$('jump').onchange=()=>{show(Number($('jump').value));$('jump').blur()}
$('number').onfocus=()=>$('number').select()
$('number').onchange=()=>show(Number($('number').value))
$('go').onsubmit=e=>{e.preventDefault();show(Number($('number').value));$('number').blur()}
$('read').onclick=()=>$('transcript').showModal()
$('close').onclick=()=>$('transcript').close()
$('wide').hidden=!document.fullscreenEnabled
$('wide').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{$('wide').hidden=true}}
document.onfullscreenchange=()=>{$('wide').textContent=document.fullscreenElement?'Exit full screen':'Full screen'}
document.addEventListener('keydown',e=>{
 if(!shown||$('transcript').open||e.target.matches('input,select')||e.altKey||e.ctrlKey||e.metaKey)return
 const keys={ArrowRight:()=>move(1),PageDown:()=>move(1),ArrowLeft:()=>move(-1),PageUp:()=>move(-1),Home:()=>show(1),End:()=>show(guide.slides.length)}
 if(Object.hasOwn(keys,e.key)){e.preventDefault();keys[e.key]()}
})
let start
$('stage').addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true})
$('stage').addEventListener('touchend',e=>{
 if(!start||e.touches.length||window.visualViewport?.scale>1)return
 const end=e.changedTouches[0],dx=end.clientX-start.clientX,dy=end.clientY-start.clientY
 if(Math.abs(dx)>Math.max(50,Math.abs(dy)*2))move(dx>0?-1:1)
 start=null
},{passive:true})
const incomplete='Open the full Term 3 link from your course materials, including the part after the # symbol.'
async function openLink(){
 const match=/^#(v[a-f0-9]{48})(?:\.(\d{1,3}))?$/.exec(location.hash)
 if(!match){notice(incomplete);return}
 if(!window.crypto?.subtle){notice('Open the link in a current browser using HTTPS.');return}
 token=match[1]
 try{
  const digest=await crypto.subtle.digest('SHA-256',encoding.encode(token))
  key=await crypto.subtle.importKey('raw',digest,'AES-GCM',false,['decrypt'])
  guide=JSON.parse(new TextDecoder().decode(await getData('guide.bin')))
  for(const [n,label]of guide.chapters)$('jump').add(new Option(label,n))
  $('total').textContent=guide.slides.length
  const requested=Number(match[2])||1
  const initial=location.search.includes('edition=2027')?requested:(guide.legacy[requested]||requested)
  await show(initial<=guide.slides.length?initial:1)
 }catch(e){
  if(e.name==='OperationError')notice(incomplete)
  else notice('The presentation could not load. Check your connection and try again.',false,true)
 }
}
$('retry').onclick=()=>{if(guide)show(wanted);else location.reload()}
window.addEventListener('hashchange',()=>location.reload())
openLink()
