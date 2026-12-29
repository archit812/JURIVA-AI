// Estimate paper bounds against a contrasting background. Preserve the
// original for reset when the desk is light or the sheet isn't rectangular.
export function cropRect(canvas){
  const {width:w,height:h}=canvas
  const scale=Math.min(1,400/Math.max(w,h))
  const small=document.createElement('canvas')
  const W=small.width=Math.round(w*scale),H=small.height=Math.round(h*scale)
  const ctx=small.getContext('2d')
  ctx.drawImage(canvas,0,0,W,H)
  const {data}=ctx.getImageData(0,0,W,H),cols=new Uint16Array(W),rows=new Uint16Array(H)
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=(y*W+x)*4
    if(Math.min(data[i],data[i+1],data[i+2])>160){cols[x]++;rows[y]++}
  }
  const bounds=(arr,max)=>{
    let lo=arr.findIndex(n=>n>max*.24),hi=arr.length-1
    while(hi>0&&arr[hi]<=max*.24)hi--
    if(lo<0||hi-lo<arr.length*.28)return [0,arr.length]
    return [Math.max(0,lo-3),Math.min(arr.length,hi+4)]
  }
  const [l,r]=bounds(cols,H),[t,b]=bounds(rows,W)
  return [l*w/W,t*h/H,(r-l)*w/W,(b-t)*h/H]
}
export function canvasFor(source,rect=[0,0,source.videoWidth||source.width,source.videoHeight||source.height]){
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,1920/Math.max(rect[2],rect[3]))
  canvas.width=Math.round(rect[2]*scale)
  canvas.height=Math.round(rect[3]*scale)
  if(!canvas.width||!canvas.height)throw Error('Image unavailable.')
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(source,...rect,0,0,canvas.width,canvas.height)
  return canvas
}
export function editor(host,original,crop){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  let base,mode='ink',active=null,start,history=[]
  host.append(canvas)
  function draw(){
    ctx.drawImage(base,0,0)
    for(const stroke of history){
      ctx.beginPath()
      ctx.strokeStyle=stroke.color
      ctx.lineWidth=stroke.width
      ctx.lineCap=ctx.lineJoin='round'
      for(const p of stroke.points)ctx.lineTo(...p)
      ctx.stroke()
    }
  }
  function reset(auto){
    base=canvasFor(original,auto?cropRect(original):undefined)
    canvas.width=base.width
    canvas.height=base.height
    active=null
    history=[]
    draw()
  }
  reset(crop)
  function position(e){
    const r=canvas.getBoundingClientRect()
    return [Math.round(Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))*canvas.width),
      Math.round(Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))*canvas.height)]
  }
  canvas.onpointerdown=e=>{
    if(active!==null)return
    active=e.pointerId
    canvas.setPointerCapture(active)
    start=position(e)
    if(mode!=='crop')history.push({color:mode==='ink'?'#b51d26':'#ffd40066',width:Math.max(2,canvas.width/(mode==='ink'?260:38)),points:[start]})
  }
  canvas.onpointermove=e=>{
    if(e.pointerId!==active)return
    const [x,y]=position(e)
    if(mode!=='crop')history[history.length-1].points.push([x,y])
    draw()
    if(mode==='crop'){ctx.strokeStyle='#2882ff';ctx.lineWidth=4;ctx.strokeRect(...start,x-start[0],y-start[1])}
  }
  canvas.onpointerup=e=>{
    if(active!==e.pointerId)return
    active=null
    draw()
    if(mode!=='crop')return
    const [x,y]=position(e),w=Math.abs(x-start[0]),h=Math.abs(y-start[1])
    if(w<40||h<40)return
    base=canvasFor(canvas,[Math.min(x,start[0]),Math.min(y,start[1]),w,h])
    canvas.width=w;canvas.height=h
    history=[]
    draw()
  }
  canvas.onpointercancel=()=>{active=null;draw()}
  return {mode:value=>{mode=value},reset,undo:()=>{history.pop();draw()},result:()=>canvas.toDataURL('image/jpeg',.87)}
}
