// Render Open Bot Avatar's projected slices, with Pingo's features painted on the eye plane.
const PingoMotion = (() => {
  const { avatarFrame, createAnimator, pointerGaze, moodProgress } = window.PingoRuntime
  // Embed pingo.json once for the offline studies.
  const definition={
    "version": 1,
    "id": "pingo",
    "name": "Pingo",
    "body": {
      "path": "M54 8C56 24 89 32 89 57C89 79 72 92 50 92C27 92 11 78 11 57C11 35 34 25 48 9C50 7 52 7 54 8Z"
    },
    "eyes": {
      "x": 50,
      "y": 53,
      "spacing": 26,
      "scale": 1.16
    }
  }
  const tau = 2 * Math.PI
  const clamp = n => Math.max(0, Math.min(1, n))
  const ease = t => clamp(t) ** 2 * (3 - 2 * clamp(t))
  const pulse = t => Math.sin(Math.PI * clamp(t)) ** 2
  // Keep the character palette separate from the editor. The face, hand and
  // reflection use the same pigment whether the drop is small or enlarged.
  const tones = {
    laranja: {
      label:'Laranja', top:'#ffae57', base:'#ff8b40', shade:'#f36b2c',
      ink:'#49200f', blush:'#ed5b30', gleam:'#ffe7ba', shine:'#ffcf8e',
      mitten:'#ff9a49', edge:'#c75821', glint:'#ffd28c'
    },
    creme: {
      label:'Creme', top:'#fff8df', base:'#ffe8bc', shade:'#f0c88f',
      ink:'#503022', blush:'#f59c7c', gleam:'#fff9e9', shine:'#ffffff',
      mitten:'#ffebc7', edge:'#b37b4e', glint:'#fffdfa'
    },
    sol: {
      label:'Sol', top:'#ffe56b', base:'#ffca34', shade:'#f5a021',
      ink:'#4f2a09', blush:'#ff883a', gleam:'#fff6c2', shine:'#fff4aa',
      mitten:'#ffd34e', edge:'#ba6b0e', glint:'#fff8b5'
    },
    goiaba: {
      label:'Goiaba', top:'#ffaaa0', base:'#ff7b78', shade:'#ec5757',
      ink:'#501919', blush:'#e8484d', gleam:'#ffe6d8', shine:'#ffd7c8',
      mitten:'#ff9390', edge:'#b73638', glint:'#ffdbcb'
    },
    menta: {
      label:'Menta', top:'#b8f4db', base:'#7be0b9', shade:'#45bb9c',
      ink:'#153c33', blush:'#ef9573', gleam:'#e5fff5', shine:'#edfff2',
      mitten:'#94e9c8', edge:'#297d6e', glint:'#dbffef'
    },
    ceu: {
      label:'Céu', top:'#abe6ff', base:'#69c4fc', shade:'#389ae1',
      ink:'#12324c', blush:'#fd9e90', gleam:'#effaff', shine:'#def7ff',
      mitten:'#86d4ff', edge:'#256daa', glint:'#d6f6ff'
    }
  }
  const eyesOnly = {...definition,eyes:{x:50,y:55,spacing:25,scale:1.45}}
  const winkAmount=t=>ease((t-.23)/.13)*(1-ease((t-.65)/.15))

  // C uses Open Bot Avatar's own eyes. Feed the gesture to the pose so the
  // library handles projection, blinking and the morph between expressions.
  function variantOptions(options){
    const paint=Object.hasOwn(tones,options.tone)?tones[options.tone]:tones.laranja
    const opts={...options,paint,color:paint.base,eyeColor:paint.ink}
    if(opts.variant!=='C') return opts
    const {state,cue}=opts
    const native={...opts,definition:eyesOnly,eyeColor:'#151515'}
    if(!['waiting','blocked','copied'].includes(cue)) return native
    native.state={...state,pose(ctx){
      const pose=state.pose(ctx)
      if(cue==='waiting') return {...pose,eyes:{arc:0,slit:1}}
      if(cue==='blocked') return {...pose,squintL:.25,squintR:.85,eyes:{arc:0,slit:.28}}
      // The renderer's blink floor is 20% height. Squint reduces height by 40% per unit.
      return {...pose,squintR:2*winkAmount(ctx.reducedMotion ? .52 : ctx.stateAge)}
    }}
    return native
  }
  function nativeEye(c,mark,color){
    c.fillStyle=c.strokeStyle=color
    if(mark.shape==='pill'){
      c.beginPath()
      c.roundRect(mark.x,mark.y,mark.width,mark.height,mark.radius)
      c.fill()
    }else if(mark.shape==='arc'){
      c.lineWidth=mark.strokeWidth
      c.stroke(new Path2D(mark.d))
    }else c.fill(new Path2D(mark.d))
  }

  // A continuous scribble, with a tall loop followed by a pair of shorter arches.
  // Sample the same path for the tip, ink and gaze so their timing cannot drift.
  const cursive = [[31,97],
    [36,96, 43,86, 39,89],
    [36,90, 33,99, 39,96],
    [43,94, 45,90, 43,94],
    [41,98, 44,97, 48,93],
    [53,89, 47,97, 51,95],
    [55,93, 56,90, 56,94],
    [56,98, 61,94, 65,94],
    [68,93, 70,94, 71,95]
  ]
  const segmentCount=cursive.length-1
  function strokePoint(u){
    const index = Math.min(segmentCount-1,Math.floor(u*segmentCount))
    const t = u*segmentCount-index, k=1-t
    const a = cursive[index], b = cursive[index+1]
    const point = axis=>k*k*k*a[a.length-2+axis]+3*k*k*t*b[axis]+3*k*t*t*b[axis+2]+t*t*t*b[axis+4]
    return [point(0),point(1)]
  }
  const writingPeriod = 3.25
  function handwriting(t) {
    const phase = t % writingPeriod
    const stroke = clamp((phase-.28)/2.08)
    const u = stroke - .017 * Math.sin(stroke * tau * 4)
    const [tx,ty] = strokePoint(u)
    const lift = pulse((phase - 2.42) / .83)
    const back = ease((phase - 2.58) / .61)
    const x = tx+(31-tx)*back, y=ty+(97-ty)*back-6*lift
    return {u, lift, back, x,y,sweep:(x-31)/40, angle:(94-y)/5}
  }
  function breath(t) {
    const phase=Math.max(0,t-1.5)%3.7
    return phase<1.5?ease(phase/1.5):1-ease((phase-1.5)/2.2)
  }
  const yawn=t=>pulse((t-.15)/1.35)
  const writing = {id:'writing', pose:ctx=>{
    const t = ctx.reducedMotion ? 1.3 : (ctx.stateAge || 0)
    const {sweep,angle,lift} = handwriting(t)
    const {sweep:lead} = handwriting(t+.09)
    return {...ctx.base, yaw:-.46 + sweep*.46, pitch:.38*lift-.42+.07*angle,
      roll:-7+13*sweep+1.7*angle, gazeX:2*lead-1, gazeY:.96-.48*lift,
      sy:.976+.022*angle+.04*lift, sx:1.016-.012*angle,
      blink:pulse((t%writingPeriod-2.62)/.23)}
  }}
  const nap = {id:'nap',pose:ctx=>{
    const t = ctx.reducedMotion ? 0 : (ctx.stateAge || 0)
    const inhale = breath(t)
    const stretch=yawn(t), settle=pulse((t-1.28)/.5)
    return {...ctx.base,roll:9-12*stretch-3*inhale, pitch:-.24+.15*inhale+.49*stretch, yaw:-.26,
      sy:.82+.09*inhale+.22*stretch-.024*settle,
      sx:1.08-.046*inhale-.125*stretch+.014*settle, blink:1}
  }}
  const nod = {id:'saved',pose:ctx=>{
    const t = ctx.reducedMotion ? 2 : (ctx.stateAge || 0)
    const dip = pulse((t-.12)/.36), hop = pulse((t-.37)/.54), land = pulse((t-.81)/.23)
    return {...ctx.base, roll:-4-5*hop, pitch:.18-.32*dip+.12*hop,
      sy:1-.11*dip+.05*hop-.06*land, sx:1+.065*dip-.028*hop+.035*land, lift:-7*hop}
  }}
  const wink = {id:'copied',pose:ctx=>{
    const t = ctx.reducedMotion ? .5 : (ctx.stateAge || 0)
    const tilt = pulse((t-.11)/.82)
    return {...ctx.base, roll:-10*tilt, yaw:-.26-.1*tilt, lift:-2*tilt}
  }}

  function line(c, x, y, mx, my, ex, ey, width, color) {
    c.beginPath()
    c.moveTo(x,y)
    c.quadraticCurveTo(mx,my,ex,ey)
    c.lineWidth=width
    c.strokeStyle=color
    c.stroke()
  }
  function oval(c,x,y,w,h,color) {
    c.beginPath()
    c.ellipse(x,y,w,h,0,0,tau)
    c.fillStyle=color
    c.fill()
  }
  // A face has the same proportions in the header, on the plane and in a close-up.
  // The height includes the rounded stroke caps. The mouth scale leaves the yawn intact.
  const faces = {
    A: {height:11.35, width:5.25, lid:3.25, center:0,   gleam:1.1, mouth:1,   cheek:[19.3,7.7]},
    B: {height:14.2,  width:7.6,  lid:4.35, center:-.9, gleam:1.7, mouth:.66, cheek:[20.5,8.5]}
  }
  function face(c,frame,eyes,mix,times,style,paint) {
    if(eyes.length!==2 || frame.surface.view.facing<=.04) return
    const {writing,nap,copied,smile,waiting,blocked,working} = mix
    const {dx,dy}=frame.surface.eyes[0]
    const wink = copied*winkAmount(times.copied)
    const stretch=nap*yawn(times.nap), inhale=nap*breath(times.nap)
    c.save()
    // The two matrices coincide on a flat face. Use their midpoint on curved profiles.
    c.transform(...eyes[0].matrix.map((v,i)=>(v+eyes[1].matrix[i])/2))
    c.globalAlpha=ease((frame.surface.view.facing-.04)/.34)
    c.translate(50+dx*.72,53+dy*.65-working*2.3)
    for(const side of [-1,1]){
      const eye = eyes.find(e=>e.key===(side===-1?'eye-0':'eye-1'))
      const closure = eye.mark.shape==='pill' ? ease((.67-eye.mark.height/eye.mark.width/2.75)/.54) : 0
      const x = side*13, y=dy*.35 + writing*.6 + style.center
      const shut = Math.max(nap,side===1?wink:0,closure)
      oval(c,side*style.cheek[0],style.cheek[1]-smile*.8+blocked,
        5.2+smile*.5,2.55+smile*.35,paint.blush)
      const curve = Math.max(shut,smile)
      // The open eye collapses into a curved lid. A wink closes one eye fully.
      const bow = (4.7*shut - 5.8*smile + 2*stretch)*style.lid/3.25
      const halfHeight = (.5-ease(curve*1.45)*.5)*(style.height-style.width-1.8*writing-3*waiting)
      const halfWidth = (style.lid+.9*nap+.55*smile)*ease((curve-.2)*1.25)
      const px=x+dx*.28, py=y+1.2*shut+smile-working*1.3+waiting
      const stroke=style.width+(style.lid-style.width)*curve
      // Bring the endpoints together before spreading them into an eyelid.
      line(c,px-halfWidth,py-bow*.25-halfHeight,px,py+bow*.75,
        px+halfWidth,py-bow*.25+halfHeight,stroke,paint.ink)
      if(curve<.55){
        const gleam=style.gleam*(1-curve/.55)
        oval(c,px-.55,py-halfHeight+.35+writing*2.7,gleam,gleam,paint.gleam)
      }
      if(blocked>.01){
        const browY=py-style.height*.5-3
        c.save()
        c.globalAlpha*=blocked
        line(c,px-side*4,browY-2,px,browY+1,px+side*3,browY+1,2.35,paint.ink)
        c.restore()
      }
    }
    const hw=(7.35+smile*1.15-writing*2.65-nap*3.25-waiting*2.9-blocked*1.8)*
      (style.mouth+(1-style.mouth)*Math.max(writing,nap,blocked))
    const y=10.8+nap*.6+writing+blocked*3
    const opening=stretch+.16*inhale
    const base=(9-5*writing-5.6*nap-8*waiting-14*blocked-4*working)*(1-opening)*Math.sqrt(style.mouth)
    // Both lips start on the same smile, then separate for the yawn.
    const halfWidth=hw*(1-.27*opening), centerY=y+1.4*opening
    const rise=5.9*opening, lip=halfWidth*(.54+.46*opening)
    c.beginPath()
    c.moveTo(-halfWidth,centerY)
    c.bezierCurveTo(-lip,centerY+base*.67-rise,lip,centerY+base*.67-rise,halfWidth,centerY)
    c.bezierCurveTo(lip,centerY+base*.67+rise,-lip,centerY+base*.67+rise,-halfWidth,centerY)
    c.closePath()
    c.fillStyle=c.strokeStyle=paint.ink
    c.lineWidth=3.25
    c.fill()
    c.stroke()
    c.restore()
  }

  function pencil(c,t,alpha,paint) {
    const {u,lift,back,sweep,angle,x,y}=handwriting(t)
    c.save()
    c.globalAlpha=alpha*(1-back)*.88
    c.strokeStyle='#ffbe78'
    c.lineWidth=1.55
    c.beginPath()
    for(let i=0;i<=64;i++) c.lineTo(...strokePoint(u*i/64))
    c.stroke()
    c.globalAlpha=alpha
    c.translate(x,y)
    c.rotate(1.07-.42*sweep+.12*angle+.11*lift)
    // A light wooden point, two painted sides, brass ferrule and a red eraser.
    c.fillStyle='#ff8069'
    c.beginPath(); c.roundRect(-3.7,-35,7.4,9,2); c.fill()
    c.fillStyle='#ffda88'; c.fillRect(-3.7,-28,7.4,20)
    c.fillStyle='#e48932'; c.fillRect(.2,-28,3.5,20)
    c.fillStyle='#ffedc2'; c.fillRect(-3.7,-30,7.4,3)
    c.beginPath(); c.moveTo(-3.7,-8); c.lineTo(3.7,-8); c.lineTo(0,0); c.closePath()
    c.fillStyle='#ffe1b0'; c.fill()
    c.beginPath(); c.moveTo(-1.35,-3); c.lineTo(1.35,-3); c.lineTo(0,.3); c.closePath()
    c.fillStyle='#49200f'; c.fill()
    // A tiny mitten closes around the shaft as the pencil moves.
    oval(c,.3,-15.4,6.3,5.8,paint.edge)
    oval(c,-.4,-15.2,5.9,5.25,paint.mitten)
    line(c,-4,-16.1,-3.2,-18,-1,-18.1,1.35,paint.glint)
    c.restore()
  }
  function dreams(c,t,alpha) {
    for(let i=0;i<2;i++){
      const u=(t/3.7+i*.5+.24)%1
      const size=5.4+u*5
      c.save()
      c.translate(79+u*13+2*Math.sin(tau*u),36-33*u)
      c.rotate(-.25+u*.4)
      c.globalAlpha=alpha*ease(u*5)*ease((1-u)*4)
      c.strokeStyle='#ffcf90'
      c.lineWidth=1.55
      c.beginPath()
      c.moveTo(-size/2,-size/2)
      c.lineTo(size/2,-size/2)
      c.lineTo(-size/2,size/2)
      c.lineTo(size/2,size/2)
      c.stroke()
      c.restore()
    }
  }
  const paths=new Map()
  function shapePath(p){
    let cached=paths.get(p.id)
    if(!cached||cached.d!==p.d){
      cached={d:p.d,path:new Path2D(p.d)}
      paths.set(p.id,cached)
    }
    return cached.path
  }
  function draw(c,frame,mix,t,opts,age) {
    const {paint}=opts
    const scale=c.canvas.width/122
    c.setTransform(scale,0,0,scale,scale*11,scale*11)
    c.clearRect(-11,-11,122,122)
    c.save()
    c.transform(...frame.root)
    c.lineCap=c.lineJoin='round'
    const outlines=new Map(frame.paths.map(p=>[p.id,p]))
    const eyes=[]
    const volume=c.createLinearGradient(0,20,0,92)
    volume.addColorStop(0,paint.top)
    volume.addColorStop(.72,paint.base)
    volume.addColorStop(1,paint.shade)
    for(const shape of frame.shapes){
      if(shape.kind==='eye'){
        eyes.push(shape)
        if(opts.variant!=='C') continue
      }
      if(shape.kind==='ribbon'&&shape.front) continue
      c.save()
      c.transform(...shape.matrix)
      if(shape.kind==='eye') nativeEye(c,shape.mark,frame.ink)
      else if(shape.kind==='slice'){
        const path=outlines.get(shape.path)
        c.fillStyle=volume
        c.fill(shapePath(path),path.evenOdd?'evenodd':'nonzero')
      } else {
        c.fillStyle=shape.fill
        c.fill(new Path2D(shape.d))
      }
      c.restore()
    }
    if(eyes.length===2 && frame.surface.view.facing>.74){
      c.save()
      c.globalAlpha=ease((frame.surface.view.facing-.74)/.22)
      line(c,24,43,26,39,31,35,3.6,paint.shine)
      c.restore()
    }
    if(opts.variant!=='C') face(c,frame,eyes,mix,t,faces[opts.variant]??faces.B,paint)
    for(const s of frame.shapes){
      if(s.kind!=='ribbon'||!s.front) continue
      c.save();c.transform(...s.matrix);c.fillStyle=s.fill;c.fill(new Path2D(s.d));c.restore()
    }
    c.restore()
    c.lineJoin=c.lineCap='round'
    if(typeof PingoStates!=='undefined') PingoStates.decorate(c,opts.cue,age,opts.reducedMotion)
    if(mix.writing>.01) pencil(c,t.writing,mix.writing,paint)
    if(mix.nap>.01) dreams(c,t.nap,mix.nap*ease((t.nap-.9)/.6))
  }
  let pointer=null
  window.addEventListener('pointermove',e=>{
    pointer=e.pointerType==='mouse'?{x:e.clientX,y:e.clientY}:null
  },{passive:true})
  document.addEventListener('pointerleave',()=>{pointer=null})
  function mountAvatar(host,initial){
    const role=host.dataset.bot
    const scene=role==='friend'?host.closest('.scene'):null
    let previousGround
    const canvas=document.createElement('canvas')
    canvas.style.cssText='display:block;position:absolute;inset:-11%;width:122%;height:122%;pointer-events:none'
    host.replaceChildren(canvas)
    const c=canvas.getContext('2d')
    const animator=createAnimator()
    let opts=variantOptions(initial), id, visible=true, width=0, last=-Infinity
    let previous={}, mix={}, entered=performance.now()
    const times={writing:0,nap:0,copied:0}
    function queue(){
      if(!id&&visible&&width&&!document.hidden) id=requestAnimationFrame(tick)
    }
    function tick(now){
      id=0
      if(!visible||!width||document.hidden) return
      const key=opts.cue
      const reduced=opts.reducedMotion
      const age=Math.max(0,(now-entered)/1000)
      const interval=role==='friend'&&key!=='idle'&&key!=='nap'?1000/60:1000/30
      if(now-last<interval-1){queue();return}
      last=now
      const target=opts.followPointer&&pointer?pointerGaze(pointer,host.getBoundingClientRect()):null
      const step=animator.step({...opts,now,target})
      const frame=avatarFrame(opts.definition,{...opts,...step,time:now/1000,size:width})
      const blend=reduced?1:moodProgress(age*1000)
      const channels={nap:key==='nap',writing:key==='writing',copied:key==='copied',
        smile:opts.mood==='happy'||key==='done',waiting:key==='waiting',blocked:key==='blocked',working:key==='working'}
      for(const [k,v] of Object.entries(channels)){
        const from=previous[k]??Number(v)
        mix[k]=from+(Number(v)-from)*blend
      }
      // Keep each prop where it was during a transition instead of replaying its first frame.
      if(Object.hasOwn(times,key)) times[key]=reduced?({writing:1.3,nap:1.7,copied:.52})[key]:step.stateAge
      draw(c,frame,mix,times,opts,step.stateAge)
      if(scene){
        // Open Bot Avatar rotates and scales around the base of the drop (50,92).
        const [a,b,,d,,f]=frame.root
        const height=92-(50*b+92*d+f)
        const ground=Math.min(1.09,Math.max(.72,Math.hypot(a,b)-height*.036)).toFixed(3)
        if(ground!==previousGround){
          scene.style.setProperty('--pingo-ground',ground)
          previousGround=ground
        }
      }
      // The large preview can demonstrate a whole loop. The app settles after one line.
      if(!reduced && !(key==='writing'&&role!=='friend'&&age>2.55)) queue()
    }
    const resize=new ResizeObserver(([entry])=>{
      width=entry.contentRect.width
      if(!width) return
      canvas.width=canvas.height=Math.ceil(width*1.22*Math.max(2,devicePixelRatio))
      last=-Infinity
      queue()
    })
    const inView=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;queue()})
    resize.observe(host)
    inView.observe(host)
    return {
      update(next){
        if(next.cue!==opts.cue){
          previous={...mix}
          entered=performance.now()
        }
        opts=variantOptions(next)
        last=-Infinity
        queue()
      },
      destroy(){
        cancelAnimationFrame(id)
        resize.disconnect()
        inView.disconnect()
        scene?.style.removeProperty('--pingo-ground')
        canvas.remove()
      }
    }
  }
  return { definition, tones, mountAvatar, writing, nap, nod, wink }
})()
