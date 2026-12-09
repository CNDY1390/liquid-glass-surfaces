// Closed-form damped spring, matching Compose SpringSimulation.
export class Spring {
  constructor(value = 0, params = { stiffness: 170, dampingRatio: 1 }) {
    this.x = value
    this.v = 0
    this.target = value
    this.setParams(params)
  }

  setParams({ stiffness, dampingRatio }) {
    this.k = stiffness
    this.c = 2 * dampingRatio * Math.sqrt(stiffness)
    return this
  }

  setTarget(t) { this.target = t; return this }

  snap(v) { this.x = v; this.v = 0; this.target = v; return this }

  step(dt) {
    const x = this.x - this.target, v = this.v
    const a = this.c / 2, d = a * a - this.k
    const decay = Math.exp(-a * dt)
    if (Math.abs(d) < 1e-8) {
      const b = v + a * x
      this.x = this.target + (x + b * dt) * decay
      this.v = (v - a * b * dt) * decay
    } else if (d < 0) {
      const w = Math.sqrt(-d), cos = Math.cos(w * dt), sin = Math.sin(w * dt)
      this.x = this.target + decay * (x * cos + (v + a * x) * sin / w)
      this.v = decay * (v * cos - (a * v + this.k * x) * sin / w)
    } else {
      const w = Math.sqrt(d), r1 = -a + w, r2 = -a - w
      const b = (v - r2 * x) / (r1 - r2)
      const p = b * Math.exp(r1 * dt), q = (x - b) * Math.exp(r2 * dt)
      this.x = this.target + p + q
      this.v = r1 * p + r2 * q
    }
  }

  settled(eps = 0.001) {
    return Math.abs(this.x - this.target) < eps && Math.abs(this.v) < eps * 60
  }
}

export const SUB_DT = 1 / 240

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
export const mix = (a, b, t) => a + (b - a) * t

/** CSS 三次贝塞尔缓动求解(Compose EaseOut = cubicBezier(0,0,0.58,1)) */
export function cubicBezier(p1x, p1y, p2x, p2y) {
  const cx = 3 * p1x, bx = 3 * (p2x - p1x) - cx, ax = 1 - cx - bx
  const cy = 3 * p1y, by = 3 * (p2y - p1y) - cy, ay = 1 - cy - by
  const sampleX = t => ((ax * t + bx) * t + cx) * t
  const sampleY = t => ((ay * t + by) * t + cy) * t
  const sampleDX = t => (3 * ax * t + 2 * bx) * t + cx
  return x => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 5; i++) {
      const err = sampleX(t) - x
      if (Math.abs(err) < 1e-5) break
      const d = sampleDX(t)
      if (Math.abs(d) < 1e-6) break
      t -= err / d
    }
    return sampleY(clamp(t, 0, 1))
  }
}
