// Draw soft folds in screen space. Each cross section has a separate reflected
// light gradient, so the highlights follow the edge as the window changes size.
const JurivaArt=(()=>{
  const dark='#0a0b20'
  const colors={
    ice:['#273698','#16c3ff','#8853f5','#fa75dd','#612bbe','#2fdffe','#34309d'],
    mauve:['#4633ae','#906aff','#ff77d6','#ff96dc','#8946fa','#533fea','#2696fa'],
    sky:['#071a6c','#4667fc','#49f3ff','#2799ff','#6456ff','#ae61ff','#3826a2'],
    silk:['#5655da','#8adfff','#dadbff','#e6adff','#fc90ec','#8a72ff','#6695ff'],
    violet:['#2b2069','#693fff','#945aff','#e1b2ff','#7077ff','#263abc','#420c8a']
  }
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))
  const mix=(a,b,p)=>a.map((v,i)=>v+(b[i]-v)*p)
  const css=a=>'rgb('+a.map(Math.round).join(',')+')'
  function paint(el,kind){
    const ctx=el.getContext('2d',{alpha:false})
    const size=el.getBoundingClientRect()
    const ratio=Math.min(devicePixelRatio||1,2,2500/Math.max(1,size.width))
    const w=Math.round(size.width*ratio),h=Math.round(size.height*ratio)
    if(!w||!h||el.dataset.painted===kind+w+'x'+h)return
    el.dataset.painted=kind+w+'x'+h
    el.width=w;el.height=h
    function base(color){
      ctx.fillStyle=color
      ctx.fillRect(0,0,w,h)
    }
    function glow(x,y,rx,ry,color,strength){
      ctx.save();ctx.translate(w*x,h*y);ctx.scale(w*rx,h*ry)
      const g=ctx.createRadialGradient(0,0,0,0,0,1)
      g.addColorStop(0,color);g.addColorStop(1,color+'00')
      ctx.globalAlpha=strength;ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
    }
    function fold(edge,depth,palette,back,phase=0,power=1,lip=.012){
      const shades=colors[palette].map(rgb),bottom=rgb(back)
      shades.push(shades[0])
      for(let x=0;x<w;x++){
        const t=x/w
        const f=typeof edge==='function'?edge(t):edge
        const y=f*h
        const d=h*(typeof depth==='function'?depth(t):depth)
        const point=(t*.84+phase+1)%1*(shades.length-1)
        const i=Math.floor(point)
        const k=point-i
        const c=mix(bottom,mix(shades[i],shades[i+1],k*k*(3-2*k)),power)
        const gradient=ctx.createLinearGradient(0,y,0,y+d)
        const highlights=[[0,mix(c,[255,255,255],lip*7)],[lip,c],[.077,mix(c,bottom,.13)],[.19,mix(c,bottom,.37)],[.38,mix(c,bottom,.71)],[.68,mix(c,bottom,.93)],[1,bottom]]
        highlights.forEach(([s,color])=>gradient.addColorStop(s,css(color)))
        ctx.fillStyle=gradient
        ctx.fillRect(x,y,1,d>0?h+Math.abs(y):-h-Math.abs(y))
      }
    }
    const sin=Math.sin,cos=Math.cos
    base(dark)
    switch(kind){
      case 'reference':
        base('#282d78')
        glow(.21,.48,.48,.6,'#473ac6',.68)
        fold(x=>.147+.095*sin(6.6*x-1.72)-.054*x,x=>-.235-.105*cos(x*9),'ice','#212665',.118,1,.004)
        fold(x=>-.05+.164*sin(x*7.6-3.72),-.195,'mauve','#22235f',-.235,.95,.01)
        glow(.08,.008,.28,.084,'#0ccdff',.78)
        glow(.972,.01,.16,.09,'#10cfff',.85)
        fold(x=>.54+.108*sin(7.4*x-1)-.1*x,x=>.11+.23*cos(x*3)**2,'ice','#232969',.449,.94,.004)
        fold(x=>.959+.116*cos(7*x-.3)-.105*x,.33,'mauve','#1f2664',.2,.94,.006)
        fold(x=>1.14+.196*cos(12*x-6.3),.16,'ice','#1d2664',.65,.84)
        glow(1,.44,.182,.24,'#00c7ff',.69)
        glow(.98,.98,.21,.11,'#00aefe',.62)
        break
      case 'tide':
        base('#100f31')
        glow(.5,.5,.56,.7,'#373492',.68)
        fold(x=>.23+.25*sin(x*4.9-1.1)+.15*x,x=>-.43+.14*sin(x*7),'sky','#0d102c',.22,.94)
        fold(x=>.39+.42*sin(4.85*x-1.55),x=>.55+.3*cos(x*4),'ice','#130e33',.54,.88)
        fold(x=>.83-.37*sin(x*5.45-1.2),x=>.33+.22*sin(6*x)**2,'mauve','#161039',.19,1,.019)
        fold(x=>.9+.29*cos(x*5-3.6),.43,'sky','#090e28',.33,.82)
        break
      case 'court':
        base('#24216e')
        glow(.75,.12,.69,.6,'#7472f4',.72)
        fold(x=>.27-.26*x+.087*cos(5*x-.5),-.37,'sky','#141752',.42,.63)
        fold(x=>.69+.14*sin(5.1*x-1.6),.35,'ice','#292677',.13,1)
        fold(x=>.96-.24*x+.054*sin(7*x),.34,'mauve','#1f165a',.04,.78)
        fold(x=>1.01-.16*x+.071*sin(x*5),.35,'sky','#121036',.48,.9)
        break
      case 'eclipse':
        base('#090a15')
        glow(.45,.43,.55,.65,'#151934',.6)
        fold(x=>.39-.49*x-.24*sin(4*x),-.36,'violet','#191544',.19,.86)
        fold(x=>.5-1.7*x-.15*sin(8*x),-.46,'sky','#0c1132',.29)
        fold(x=>1.18-.59*x+.31*sin(4*x),.38,'mauve','#1c144e',.59,.92)
        fold(x=>1.55-.72*x+.23*sin(4.5*x),.4,'sky','#0e113c',.55,.89)
        break
      case 'ink':
        base('#111435')
        glow(.1,.8,.75,.9,'#2a32a7',.8)
        glow(.84,.45,.62,.73,'#a641c0',.44)
        fold(x=>.78+.13*sin(x*5-2),.54,'violet','#100f30',.1,.84)
        fold(x=>1.02-.38*x+.11*sin(7*x),.35,'sky','#100b32',.31,.8)
        break
      case 'folio':
        base('#171440')
        fold(x=>.34+.13*sin(x*4.2-1),-.38,'mauve','#111448',.57,.7)
        fold(x=>.78-.5*x+.126*sin(5*x-1),.44,'sky','#141244',.02,.97)
        fold(x=>.97-.31*x+.084*sin(4*x),.46,'ice','#231455',.3,.98)
        glow(.47,.33,.5,.4,'#5952cf',.44)
        break
      case 'opal':
        base('#dfe3ff')
        fold(x=>.24-.4*x+.15*sin(6*x),-.48,'silk','#a1a8f5',.25,.94)
        fold(x=>.85-.3*x+.23*sin(4*x-.7),.51,'silk','#b6bef7',.41,.97)
        fold(x=>1.1-.26*x+.14*sin(7*x),.38,'violet','#8a9ada',.78,.78)
        glow(.43,.55,.54,.73,'#e4e8ff',.89)
        break
      case 'horizon':
        base('#090a14')
        glow(.48,.82,.79,.45,'#1a256d',.66)
        fold(x=>.89+.068*cos(x*8-4)-.164*x,.33,'sky','#111445',.16,.73)
        fold(x=>.82+.077*sin(5.65*x-1.3),.24,'mauve','#101036',.56,.96)
        fold(x=>.92+.06*cos(x*7-1.22),.28,'ice','#0e0e32',.37,.98)
        fold(x=>.96+.04*sin(x*8+1),.17,'sky','#0c0e25',.41,.85)
        break
    }
    // Fine monochrome grain prevents colour banding on the wide gradients.
    const pixels=ctx.getImageData(0,0,w,h),data=pixels.data
    let seed=216614
    for(let p=0;p<data.length;p+=4){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const f=((seed>>>24)-128)*.023
      data[p]+=f;data[p+1]+=f;data[p+2]+=f
    }
    ctx.putImageData(pixels,0,0)
  }
  let observer
  function render(target){
    observer?.disconnect()
    observer=new ResizeObserver(items=>items.forEach(({target})=>paint(target,target.dataset.wave)))
    target.querySelectorAll('[data-wave]').forEach(canvas=>{
      paint(canvas,canvas.dataset.wave)
      observer.observe(canvas)
    })
  }
  return {render}
})()
