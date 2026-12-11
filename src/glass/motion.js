// Motion adapted from Kyant0/AndroidLiquidGlass, b18eb0ff.
import { Spring, SUB_DT, clamp, cubicBezier } from './springs.js'

const easeOutCompose = cubicBezier(0, 0, 0.58, 1)

export class VelocityTracker {
  constructor() { this.samples = [] }
  reset() { this.samples.length = 0 }
  add(t, pos) {
    this.samples.push([t, pos])
    while (this.samples.length && t - this.samples[0][0] > 100) this.samples.shift()
  }
  velocity() {
    const s = this.samples
    if (s.length < 2) return 0
    let st = 0, sp = 0, stt = 0, stp = 0
    const t0 = s[0][0]
    for (const [t, p] of s) { const dt = (t - t0) / 1000; st += dt; sp += p; stt += dt * dt; stp += dt * p }
    const n = s.length
    const denom = n * stt - st * st
    if (Math.abs(denom) < 1e-9) return 0
    return (n * stp - st * sp) / denom
  }
}

export class GlassEngine {
  constructor(cfg, env) {
    this.cfg = cfg
    this.env = env
    this.tabCount = env.tabCount
    this.tabWidth = cfg.geometry.tabWidth

    const m = cfg.motion
    this.x = new Spring(this.centerOf(0), m.position)
    this.press = new Spring(0, m.pressUp)
    this.interactive = new Spring(0, m.interactiveHighlight)
    this.sx = new Spring(1, m.scaleX)
    this.sy = new Spring(1, m.scaleY)
    this.vel = new Spring(0, m.velocity)
    this.barRaw = new Spring(0, m.barReturn)
    this.themeMix = new Spring(0, { stiffness: 120, dampingRatio: 1 })
    this.springs = [this.x, this.press, this.interactive, this.sx, this.sy, this.vel, this.barRaw, this.themeMix]

    this.tracker = new VelocityTracker()
    this.index = 0
    this.mode = 'rest'
    this.time = 0
    this._acc = 0
    this._raf = 0
    this._wantRun = false
    this._active = false
    this._drag = null
    this.clockRate = 1
  }

  centerOf(i) { return (i + 0.5) * this.tabWidth }
  get travel() { return this.tabWidth * Math.max(1, this.tabCount - 1) }

  setTheme(theme) {
    this.themeMix.setTarget(theme === 'dark' ? 1 : 0)
    this._wake()
  }

  goTo(i, { animate = true } = {}) {
    i = clamp(i, 0, this.tabCount - 1)
    if (i === this.index && this.mode !== 'dragging') return
    if (!animate) {
      this.index = i
      this.x.snap(this.centerOf(i))
      this._calm()
      this.env.onFrame?.(this.frameState())
      return
    }
    this._launch(i, this.env.autoSelectSpeed ?? 1)
  }

  select(i, { holdAt } = {}) {
    i = clamp(i, 0, this.tabCount - 1)
    if (i === this.index) return
    this._launch(i)
    if (holdAt !== undefined) {
      this.mode = 'holding'
      this.heldX = holdAt
      this.interactive.setTarget(1)
    }
    this.env.onSelect?.(i)
  }

  releasePress() {
    if (this.mode !== 'holding') return
    this.interactive.setTarget(0)
    this.mode = 'moving'
    this._wake()
  }

  _launch(i, rate = 1) {
    this.clockRate = rate
    this.index = i
    this.mode = 'moving'
    this.releaseAt = this.time + 1000 / 60
    this._press()
    this.x.setParams(this.cfg.motion.position).setTarget(this.centerOf(i))
    this.vel.setParams(this.cfg.motion.velocity).setTarget(0)
    this._wake()
  }

  _press() {
    const m = this.cfg.motion
    this.press.setParams(m.pressUp).setTarget(1)
    this.sx.setParams(m.scaleX).setTarget(m.pressedScale)
    this.sy.setParams(m.scaleY).setTarget(m.pressedScale)
  }

  _release() {
    const m = this.cfg.motion
    this.press.setParams(m.pressDown).setTarget(0)
    this.sx.setTarget(1)
    this.sy.setTarget(1)
    if (this.mode !== 'dragging') this.mode = 'settling'
  }

  _calm() {
    this.clockRate = 1
    this.mode = 'rest'
    this.press.snap(0)
    this.interactive.snap(0)
    this.sx.snap(1); this.sy.snap(1)
    this.vel.snap(0)
  }
  dragStart(barX, center = this.x.x) {
    this.clockRate = 1
    this.mode = 'dragging'
    this.interactive.setTarget(1)
    this._drag = { grabOffset: barX - center, lastX: barX, panel: this.barRaw.x }
    this.tracker.reset()
    this._press()
    this.x.setParams(this.cfg.motion.position)
    this.vel.setParams(this.cfg.motion.velocity)
    this._wake()
  }

  dragMove(barX) {
    if (this.mode === 'holding' && Math.abs(barX - this.heldX) >= 1) {
      this.dragStart(this.heldX, this.x.target)
    }
    const d = this._drag
    if (!d) return
    const dx = barX - d.lastX
    d.lastX = barX
    this.x.setTarget(clamp(barX - d.grabOffset, this.centerOf(0), this.centerOf(this.tabCount - 1)))
    d.panel += dx
    this.barRaw.snap(d.panel)
    this._wake()
  }

  dragEnd() {
    if (!this._drag) return
    this._drag = null
    this.interactive.setTarget(0)
    const i = clamp(Math.round(this.x.target / this.tabWidth - 0.5), 0, this.tabCount - 1)
    const changed = i !== this.index
    this.barRaw.setParams(this.cfg.motion.barReturn).setTarget(0)
    this._launch(i)
    if (changed) this.env.onSelect?.(i)
  }

  cancelDrag() {
    if (!this._drag) return
    this._drag = null
    this.interactive.setTarget(0)
    this.barRaw.setTarget(0)
    this._launch(this.index)
  }

  step(dtMs) {
    let remain = dtMs
    while (remain > 0) {
      const chunk = Math.min(remain, SUB_DT * 1000)
      this.time += chunk

      this._acc += chunk / 1000
      while (this._acc + 1e-12 >= SUB_DT) {
        if (this.mode === 'dragging') {
          this.tracker.add(this.time, this.x.x / this.tabWidth)
          this.vel.setTarget(this.tracker.velocity() / Math.max(1, this.tabCount - 1))
        }
        for (const s of this.springs) s.step(SUB_DT)
        this._acc -= SUB_DT
      }
      this._postStep()
      remain -= chunk
    }
  }

  _postStep() {
    const m = this.cfg.motion
    if (this.mode === 'moving' && this.time >= this.releaseAt
      && this.press.target === 1
      && Math.abs(this.x.x - this.x.target) < m.arriveThreshold * this.travel) {
      this._release()
    }
    if (this.mode === 'settling'
      && this.press.target === 0 && this.press.x < 0.004
      && this.interactive.settled(0.002)
      && this.x.settled(0.1) && this.sx.settled(0.002) && this.sy.settled(0.002)) {
      this._calm()
    }
  }

  _settledAll() {
    return this.mode === 'rest'
      && this.themeMix.settled(0.002)
      && this.interactive.settled(0.002)
      && this.barRaw.settled(0.05)
  }

  frameState() {
    const cfg = this.cfg
    const m = cfg.motion
    const press = clamp(this.press.x, 0, 1)
    const v = this.vel.x / m.squash.vDiv
    const cx = clamp(v * m.squash.xGain, -m.squash.max, m.squash.max)
    const cy = clamp(v * m.squash.yGain, -m.squash.max, m.squash.max)
    const sxq = 1 / (1 - cx)
    const syq = 1 - cy

    const f = clamp(this.barRaw.x / Math.max(1, this.env.barW || 1), -1, 1)
    const barShift = m.barShiftMax * Math.sign(f) * easeOutCompose(Math.abs(f))

    return {
      mode: this.mode,
      index: this.index,
      time: this.time,
      xCenter: this.x.x,
      press,
      interactive: clamp(this.interactive.x, 0, 1),
      sx: this.sx.x * sxq,
      sy: this.sy.x * syq,
      barShift,
      themeMix: clamp(this.themeMix.x, 0, 1),
    }
  }
  run() {
    this._wantRun = true
    this._wake()
  }

  _wake() {
    if (!this._wantRun || this._active) return
    this._active = true
    let last = performance.now()
    const loop = now => {
      if (!this._active) return
      this.step(Math.min(now - last, 50) * this.clockRate)
      last = now
      this.env.onFrame?.(this.frameState())
      if (this._settledAll()) {
        this._active = false
        return
      }
      this._raf = requestAnimationFrame(loop)
    }
    this._raf = requestAnimationFrame(loop)
  }

  pause() {
    this._wantRun = false
    this._active = false
    cancelAnimationFrame(this._raf)
  }

  destroy() { this.pause() }
}
