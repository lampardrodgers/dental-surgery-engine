import {engine,camera} from './engine.js'
import {layers,orientation,view,initial,clamp,setSolo} from './state.js'
import {createElement,Info,Camera,Download,ChevronDown,Layers,Smile,Tags,Plus,Minus,RotateCcw,Orbit,Maximize,MousePointer2,Mouse,Move,X,Eye,EyeOff,Box,Boxes,ScanLine,Blend,Slice,Focus,BookOpen,Activity,Drill} from 'lucide'
const icons={Info,Camera,Download,ChevronDown,Layers,Smile,Tags,Plus,Minus,RotateCcw,Orbit,Maximize,MousePointer2,Mouse,Move,X,Eye,EyeOff,Box,Boxes,ScanLine,Blend,Slice,Focus,BookOpen,Activity,Drill}
const $=s=>document.querySelector(s)
const svg=(icon)=>createElement(icons[icon],{'aria-hidden':'true'}).outerHTML
const click=(selector,fn)=>$(selector).onclick=fn
const on=(selector,v)=>$(selector).setAttribute('aria-pressed',String(v))
const canvas=$('canvas'),viewport=$('#viewport'),s=initial()
const modes=[['whole','外观','Box'],['anatomy','解剖','Slice'],['section','剖切','ScanLine'],['xray','透视','Blend'],['explode','拆解','Boxes']]
let app,frame,settle,timer,cam,fastMode=false,busy=false
document.querySelectorAll('[data-icon]').forEach(el=>{
  el.prepend(createElement(icons[el.dataset.icon],{'aria-hidden':'true'}))
  if(el.title)el.setAttribute('aria-label',el.title)
})
function toast(text){
  $('#toast').textContent=text
  $('#toast').classList.add('show')
  clearTimeout(timer);timer=setTimeout(()=>$('#toast').classList.remove('show'),2100)
}
function updateLabels(){
  let text=''
  const w=canvas.clientWidth,h=canvas.clientHeight
  const label=(x,y,name,color,side,dx,dy)=>{
    const end=x+side*dx,ty=y+dy
    if(end<60 || end>w-60 || ty<23||ty>h-21)return
    const tx=end+side*9
    text+='<path d="M'+x+' '+y+'L'+(end-side*31)+' '+ty+'H'+end+'" stroke="#7691ae" fill="none" stroke-width="1.15"/>'+
      '<circle cx="'+x+'" cy="'+y+'" r="5" stroke="white" stroke-width="2" fill="'+color+'"/>'+
      '<text x="'+tx+'" y="'+(ty+5)+'" text-anchor="'+(side>0?'start':'end')+'" fill="#374f71" stroke="#f6fbff" stroke-width="4" paint-order="stroke" font-size="14" font-weight="600">'+name+'</text>'
  }
  if(s.tags && s.explode>0){
    for(const [i,a] of [[0,-23.4],[1,-7.8],[3,7.8],[2,23.4]]){
      const [x,y]=cam.project([a*s.explode,-9,0])
      if(s.opacity[i])text+='<text x="'+x+'" y="'+y+'" text-anchor="middle" font-size="13" fill="#536d93">'+layers[i][0]+'</text>'
    }
  }else if(s.tags){
    const outer=s.view==='whole'
    const pts=outer?[[0,[4,6,3.8],-32],[2,[4,-3,2.5],16]]:
      [[0,[3.45,7.85,1],-23],[1,[4.72,4.5,0],-4],[3,[1.6,2.64,1.8],22],[2,[5.9,-2,0],20]]
    if(!s.worn&&Math.abs(s.yaw)<.67&&Math.abs(s.pitch)<.7&&s.cut>=0&&s.normal[2]===1){
      for(const [i,pos,y] of pts){
        const [x0,y0]=cam.project(pos)
        if(s.opacity[i]>.01)label(x0,y0,layers[i][0],layers[i][1],1,w*.5+cam.unit*7.45+37-x0,y)
      }
    }else if(s.view!=='explode'){
      const names=layers.filter((_,i)=>s.opacity[i]>0)
      text=names.map(([n,c],i)=>'<circle cx="'+(w-163)+'" cy="'+(120+i*27)+'" r="5" fill="'+c+'"/><text x="'+(w-150)+'" y="'+(125+i*27)+'" fill="#516989" font-size="13">'+n+'</text>').join('')
    }
  }
  $('#labels').innerHTML=text
}
function draw(){
  frame=0
  if(!app)return
  cam=app.render(s,fastMode)
  viewport.style.setProperty('--u',cam.unit+'px')
  $('#sparkles').hidden=!(s.face&&!s.worn&&s.view==='whole'&&Math.abs(s.yaw)<1.2&&s.zoom<=1.2&&s.opacity[0]>.6&&s.solo<0)
  $('#floor').hidden=s.zoom>1.3||s.explode>0||Math.abs(s.pan[0])+Math.abs(s.pan[1])>1
  updateLabels()
}
function render(fast=false){
  fastMode=fast
  clearTimeout(settle)
  if(fast)settle=setTimeout(()=>render(),140)
  if(!frame)frame=requestAnimationFrame(draw)
}
function slider(el,value) {
  el.value=value
  el.style.setProperty('--value',(value-Number(el.min))/(Number(el.max)-Number(el.min))*100+'%')
}
function rows(){
  $('#list').innerHTML=layers.map(([name,color],i)=>
    '<div class="row '+(s.selected===i?'selected ':'')+(s.opacity[i]?'':'off')+'">'+
    '<button class="tissue" data-pick="'+i+'"><i style="--tone:'+color+'"></i>'+name+'</button>'+
    '<button title="单独查看'+name+'" data-solo="'+i+'" aria-pressed="'+(s.solo===i)+'">'+svg('Focus')+'</button>'+
    '<button title="'+(s.opacity[i]?'隐藏':'显示')+name+'" data-eye="'+i+'">'+svg(s.opacity[i]?'Eye':'EyeOff')+'</button></div>').join('')
}
function layersUI(){
  rows()
  const [name,,desc]=layers[s.selected]
  $('#details').innerHTML='<div class="line">'+name+'透明度<output></output></div><input aria-label="透明度" type="range" min="0" max="100"><p>'+desc+'</p>'
  const el=$('#details input')
  const refresh=()=>{
    const percent=Math.round(100-100*s.opacity[s.selected])
    slider(el,percent)
    $('#details output').textContent=percent+'%'
  }
  el.oninput=()=>{s.opacity[s.selected]=1-el.value/100;s.solo=-1;refresh();rows();render(true)}
  refresh()
}
click('#list',e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  const d=btn.dataset
  const i=Number(d.eye??d.pick??d.solo)
  s.selected=i
  if(d.eye!==undefined){s.solo=-1;s.opacity[i]=s.opacity[i]>0?0:1}
  if(d.solo!==undefined){
    if(s.explode>0) switchView('whole')
    setSolo(s,i)
  }
  layersUI();render()
})
click('#all',()=>{s.opacity=[1,1,1,.78,1,1,1];s.solo=-1;layersUI();render()})
function setting(){
  const el=$('#setting')
  const explode=s.view==='explode',cut=s.view==='section'
  el.hidden=!(cut||explode)
  if(el.hidden)return
  const axes=[[0,0,1],[1,0,0],[0,1,0]]
  el.innerHTML='<div class="line">'+(cut?'<div>'+['正切','侧切','横切'].map((n,i)=>'<button data-axis="'+i+'">'+n+'</button>').join('')+'</div>':'拆解间距')+'<output></output></div><input aria-label="'+(cut?'切面位置':'拆解间距')+'" type="range" min="'+(cut?-100:0)+'" max="100">'
  const range=$('#setting input')
  const limit=()=>s.normal[1]?10:s.normal[0]?7.5:6.5
  const update=()=>{
    const value=Math.round(cut?s.cut*100/limit():s.explode*100)
    slider(range,value)
    $('#setting output').textContent=value+'%'
    el.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('active',axes[i].every((a,j)=>a===s.normal[j])))
  }
  range.oninput=()=>{if(cut)s.cut=range.value*limit()/100;else s.explode=range.value/100;update();render(true)}
  el.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
    s.normal=axes[i];s.cut=0;s.yaw=[-.24,1.36,-.08][i];s.pitch=[.19,.19,1.37][i];update();render()
  })
  update()
}
function sync(){
  viewport.className=s.view
  on('#tags',s.tags);on('#orbit',s.rotate);on('#face',s.face&&!s.worn)
  $('#face').disabled=s.worn||s.view!=='whole'
  document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===s.view))
  setting();layersUI();render()
}
function switchView(name){
  Object.assign(s,view(name),orientation(s.worn))
  if(name==='explode'){s.yaw=-.11;s.pitch=.14}
  if(name==='anatomy'&&!s.worn){s.yaw=-.31;s.pitch=.24}
  s.tags=name==='explode'||name==='anatomy'
  s.rotate=false
  sync()
}
$('#views').innerHTML=modes.map(([key,name,icon])=>'<button data-view="'+key+'">'+svg(icon)+name+'</button>').join('')
click('#views',e=>{
  const mode=e.target.closest('button')?.dataset.view
  if(mode)switchView(mode)
})
$('#model').onchange=async e=>{
  const worn=e.target.value==='scan'
  if(!app||busy)return
  busy=true;e.target.disabled=true;$('#loading').hidden=false
  try{await app.swap(worn);s.worn=worn;switchView(worn?'anatomy':'whole')}
  catch(err){toast(err.message);e.target.value=s.worn?'scan':'pearl'}
  finally{busy=false;e.target.disabled=false;$('#loading').hidden=true}
}
click('#face',()=>{s.face=!s.face;on('#face',s.face);render()})
click('#tags',()=>{s.tags=!s.tags;on('#tags',s.tags);render()})
click('#reset',()=>{Object.assign(s,orientation(s.worn));s.rotate=false;on('#orbit',false);render()})
click('#drawer',()=>$('.left').classList.toggle('expanded'))
click('#full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('请使用浏览器的全屏模式')}})
let last=0
function spin(t){
  if(!s.rotate)return
  s.yaw+=Math.min(50,t-last)*.00041
  last=t;render(true);requestAnimationFrame(spin)
}
click('#orbit',()=>{s.rotate=!s.rotate;on('#orbit',s.rotate);if(s.rotate)requestAnimationFrame(spin)})
function zoom(k){s.zoom=clamp(s.zoom*k,.56,5);render(true)}
click('#zoomIn',()=>zoom(1.2))
click('#zoomOut',()=>zoom(1/1.2))
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0016))}
canvas.oncontextmenu=e=>e.preventDefault()
const pointers=new Map()
const gap=()=>{const [a,b]=pointers.values();return Math.hypot(a.x-b.x,a.y-b.y)}
canvas.onpointerdown=e=>{
  $('.left').classList.remove('expanded')
  s.rotate=false;on('#orbit',false)
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId,e)
}
canvas.onpointermove=e=>{
  const prev=pointers.get(e.pointerId)
  if(!prev||!cam)return
  const pinch=pointers.size===2
  const dist=pinch?gap():0
  pointers.set(e.pointerId,e)
  const dx=e.x-prev.x,dy=e.y-prev.y
  if(pinch&&dist>0)zoom(gap()/dist)
  if(pinch||e.buttons!==1||e.shiftKey){
    s.pan[0]+=dx/cam.unit/(pinch?2:1);s.pan[1]+=dy/cam.unit/(pinch?2:1)
  }else{
    s.yaw-=dx*.008
    s.pitch=clamp(s.pitch+dy*.008,-1.57,1.57)
  }
  render(true)
}
canvas.onpointerup=canvas.onpointercancel=e=>{pointers.delete(e.pointerId);render()}
canvas.onkeydown=e=>{
  const k=e.key
  if(k==='Home')$('#reset').click()
  if(k==='+'||k==='=')zoom(1.15)
  if(k==='-')zoom(1/1.15)
  if(k.startsWith('Arrow')){
    s.yaw+=(k==='ArrowLeft'?1:k==='ArrowRight'?-1:0)*.1
    s.pitch=clamp(s.pitch+(k==='ArrowUp'?-.1:k==='ArrowDown'?.1:0),-1.57,1.57);render()
  }
}
const dialog=$('dialog')
function modal(html){$('article').innerHTML=html;dialog.showModal()}
click('#close',()=>dialog.close())
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
click('#about',()=>modal('<h2>探索一颗磨牙</h2><p>拖动旋转，滚轮缩放，右键或按住 Shift 拖动平移。触屏可双指缩放、平移。选择图层名称调节透明度，点击瞄准图标可单独查看。</p><p>双根恒磨牙是原创的三根管教学模型，比例和颜色经过艺术处理。解剖视图使用沿根管的曲面开窗，剖切视图可查看真实平面截面。</p><p>三根标本改编自 Vera Haponava（2026）的显微 CT 样例。牙骨质、血管、神经为示意。尺寸未经临床标定。</p><a href="https://doi.org/10.7488/ds/8085" target="_blank" rel="noopener">原始资料 · CC BY 4.0</a>'))
click('#download',()=>modal('<h2>导出彩色模型</h2><p>标准 GLB 文件，可导入 Blender。以下是预制版本，不包含当前镜头、透明度或演示效果。</p>'+[['pearl','双根恒磨牙 · 含独立笑脸'],['cutaway','彩色解剖剖面'],['scan','三根磨牙标本']].map(([key,n])=>'<a download href="./models/'+key+'.glb">'+svg('Download')+n+'</a>').join('')+'<p>标本改编自 Vera Haponava (2026)，CC BY 4.0。再分发时请保留署名。</p>'))
click('#shot',()=>{
  if(!app)return
  app.render(s,false,Math.min(3,2600/canvas.clientWidth))
  const out=document.createElement('canvas')
  out.width=canvas.width;out.height=canvas.height
  const ctx=out.getContext('2d');ctx.fillStyle='#f7fbff';ctx.fillRect(0,0,out.width,out.height);ctx.drawImage(canvas,0,0)
  const a=document.createElement('a');a.href=out.toDataURL();a.download='磨牙-'+s.view+'.png';a.click();render()
})
new ResizeObserver(()=>render()).observe(viewport)
$('#model').disabled=true
sync()
engine(canvas).then(instance=>{
  app=instance;draw();$('#loading').hidden=true;$('#model').disabled=false
}).catch(e=>{$('#loading').textContent=e.message;console.error(e)})
