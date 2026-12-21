// Open Bot Avatar adds the view and blends poses on interruption. Each cue uses
// its own clock so that the eyes can lead a gesture, even on the first frame.
const PingoStates = (() => {
  const clamp = x => Math.max(0, Math.min(1, x))
  const pulse = (t, start, duration) => Math.sin(Math.PI * clamp((t-start)/duration)) ** 2
  const age = ctx => ctx.reducedMotion ? 0 : ctx.stateAge || 0

  function idle(ctx) {
    const rest = ctx.rest()
    // One curious lean on an empty page before Pingo dozes off.
    const t = age(ctx)
    const peek = pulse(t, 10, 1.8) * ctx.sway
    const look = pulse(t, 9.82, 1.8) * ctx.sway
    return {...rest, roll:rest.roll-10*peek, yaw:rest.yaw-.27*peek,
      gazeX:rest.gazeX*(1-look)-look, gazeY:rest.gazeY*(1-look)+.6*look}
  }

  function working(ctx) {
    const t = age(ctx) % 3.7
    const follow = pulse(t, .12, 1.8)
    return {...ctx.rest(), yaw:-.13+.17*follow, pitch:.24+.19*follow,
      gazeX:.82, gazeY:-.6-.4*follow, roll:3+3*follow, lift:-2*follow}
  }

  function waiting(ctx) {
    const sigh = pulse(age(ctx) % 6.5, .5, 2.2)
    return {...ctx.rest(1.25), roll:-6+3*sigh, yaw:-.45+.12*sigh,
      pitch:.29-.19*sigh, gazeX:-.8+.4*sigh, gazeY:-.64+.74*sigh,
      sy:.97-.06*sigh, sx:1.02+.04*sigh}
  }

  function blocked(ctx) {
    const t = age(ctx)
    const flinch = pulse(t, .12, .36)
    const settle = pulse(t, .37, .54)
    return {...ctx.rest(1.25), roll:-5-5*flinch+3*settle, yaw:-.15, pitch:.24,
      gazeX:.64, gazeY:-.55, sy:1+.06*flinch-.05*settle,
      sx:1-.04*flinch+.04*settle, lift:-4*flinch}
  }

  function done(ctx) {
    const t = age(ctx)
    const squash = pulse(t, .12, .36) + .72*pulse(t, .97, .23)
    const u = clamp((t-.37)/.65)
    const hop = 4*u*(1-u)
    return {...ctx.rest(), lift:-13*hop, roll:6*squash-12*hop,
      sy:1-.15*squash+.035*hop, sx:1+.1*squash-.03*hop}
  }

  function flight(ctx) {
    return {...ctx.rest(), roll:-9+ctx.wave(1.8)*4, gazeX:.6,
      gazeY:-.25, lift:-1.5*ctx.wave(1.8)}
  }

  const poses = {
    idle:{id:'idle',pose:idle}, working:{id:'working',pose:working},
    waiting:{id:'waiting',pose:waiting}, blocked:{id:'blocked',pose:blocked},
    done:{id:'done',pose:done}, flight:{id:'flight',pose:flight}
  }

  // Accessories share the avatar's 100-unit drawing space but stay upright.
  function plane(c,t) {
    const rise = pulse(t % 3.7, .24, 1.8)
    c.translate(85+8*rise, 17-12*rise)
    c.rotate(-.16*rise)
    c.fillStyle='#ffb76c'
    c.beginPath()
    c.moveTo(-15,-1); c.lineTo(14,-11); c.lineTo(4,11); c.lineTo(-3,4)
    c.lineTo(-7,10); c.lineTo(-7,3); c.closePath(); c.fill()
    c.fillStyle='#fff1ca'
    c.beginPath()
    c.moveTo(-15,-1); c.lineTo(14,-11); c.lineTo(-7,3); c.fill()
    c.fillStyle='#bc5323'
    c.beginPath()
    c.moveTo(-7,10); c.lineTo(-7,3); c.lineTo(14,-11); c.lineTo(-3,4); c.fill()
  }

  function offline(c,t) {
    c.translate(11-3*pulse(t % 6.5, .5, 2.2), 13)
    c.fillStyle='#ffddb8'
    c.beginPath()
    c.moveTo(-9,8)
    c.bezierCurveTo(-18,8,-18,-5,-9,-5)
    c.bezierCurveTo(-5,-16,10,-12,10,-4)
    c.bezierCurveTo(18,-4,18,8,9,8)
    c.fill()
    c.lineWidth=4
    c.strokeStyle='#a24925'
    c.beginPath()
    c.moveTo(-9,-10); c.lineTo(9,9); c.stroke()
  }

  function warning(c,t) {
    const pop = pulse(t, .12, .36)
    c.translate(88,18-5*pop)
    c.rotate(.2+.16*pop)
    c.strokeStyle=c.fillStyle='#ff9069'
    c.lineWidth=6
    c.beginPath()
    c.moveTo(0,-12); c.lineTo(0,1); c.stroke()
    c.beginPath()
    c.arc(0,11,3.3,0,2*Math.PI); c.fill()
  }

  function sparkle(c,x,y,r) {
    c.beginPath()
    c.moveTo(x,y-r)
    c.quadraticCurveTo(x+1,y-1,x+r,y)
    c.quadraticCurveTo(x+1,y+1,x,y+r)
    c.quadraticCurveTo(x-1,y+1,x-r,y)
    c.quadraticCurveTo(x-1,y-1,x,y-r)
    c.fill()
  }

  function stars(c,t) {
    c.fillStyle='#ffe195'
    c.globalAlpha=clamp((t-.37)/.23)*clamp((1.8-t)/.54)
    if (!c.globalAlpha) return
    const burst = pulse(t,.37,1.35)
    sparkle(c,9-5*burst,24-14*burst,9)
    sparkle(c,85+6*burst,20-14*burst,11)
    c.fillStyle='#ff8b60'
    sparkle(c,91+8*burst,42-14*burst,6)
  }

  const props = {working:plane, waiting:offline, blocked:warning, done:stars}
  function decorate(c,key,t,reduced) {
    const prop = props[key]
    if (!prop) return
    c.save()
    c.lineCap='round'
    prop(c,reduced ? 1 : t)
    c.restore()
  }

  return {poses, decorate}
})()
