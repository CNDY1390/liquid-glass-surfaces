// Convert the shared Kyant outline into the edge texture used by WebGL.
import { buildCornerPoints, getSvgPath } from '../geometry.js'

export function shapePath2D(width, height, radius) {
  return new Path2D(getSvgPath({ width, height, cornerRadius: radius }))
}

function samplePolyline(width, height, radius, samplesPerCurve) {
  const corners = buildCornerPoints(width, height, [radius, radius, radius, radius])
  const points = []
  for (const corner of corners) {
    for (let k = 0; k < corner.length - 1; k += 3) {
      const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = corner.slice(k, k + 4)
      for (let i = 0; i < samplesPerCurve; i++) {
        const t = i / samplesPerCurve
        const m = 1 - t
        points.push([
          m * m * m * x0 + 3 * m * m * t * x1 + 3 * m * t * t * x2 + t * t * t * x3,
          m * m * m * y0 + 3 * m * m * t * y1 + 3 * m * t * t * y2 + t * t * t * y3,
        ])
      }
    }
    points.push(corner.at(-1))
  }
  return points
}
/**
 * 距离场 + 边界法线(逐像素,仅边缘 band 内精确;内部远处 dist = band)。
 * 返回 { dist: Float32Array, nx, ny, W, H, res } —— dist 为“内侧深度”(边缘 0,向内增),外侧为负。
 * 用于:高光带、内阴影、WebGL 轮廓纹理。
 */
export function shapeField(w, h, r, band, res = 2, pad = 0) {
  const W = Math.max(2, Math.round((w + 2 * pad) * res))
  const H = Math.max(2, Math.round((h + 2 * pad) * res))
  const poly = samplePolyline(w, h, r, 18).map(([x, y]) => [(x + pad) * res, (y + pad) * res])
  const n = poly.length
  // 预计算段法线(外向:多边形顺时针,y 向下 → 外法线 = (dy, -dx) 归一后取向外方向)
  const segs = []
  for (let i = 0; i < n; i++) {
    const [ax, ay] = poly[i]
    const [bx, by] = poly[(i + 1) % n]
    const dx = bx - ax, dy = by - ay
    const len = Math.hypot(dx, dy) || 1
    segs.push([ax, ay, bx, by, dx / len, dy / len, len])
  }
  const dist = new Float32Array(W * H)
  const nxA = new Float32Array(W * H)
  const nyA = new Float32Array(W * H)
  const bandR = band * res
  const cx = W / 2, cy = H / 2
  const rr = r * res
  const hw = (w / 2) * res, hh = (h / 2) * res

  // 快速圆角矩形 SDF 预筛(误差 < r 的百分之几,足够跳过远像素)
  const quickSD = (x, y) => {
    const qx = Math.abs(x - cx) - (hw - rr)
    const qy = Math.abs(y - cy) - (hh - rr)
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0)
    return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - rr
  }

  const path = shapePath2D(w, h, r)
  const probe = document.createElement('canvas')
  probe.width = probe.height = 1
  const pctx = probe.getContext('2d')
  pctx.setTransform(1, 0, 0, 1, 0, 0)   // 身份变换:路径与查询点同在形状本地坐标系,语义无歧义

  for (let py = 0; py < H; py++) {
    for (let px = 0; px < W; px++) {
      const i = py * W + px
      const x = px + 0.5, y = py + 0.5
      const q = quickSD(x, y)
      if (q < -bandR - 3 * res) { dist[i] = band; continue }       // 深内部
      if (q > 3 * res) { dist[i] = -q / res; continue }            // 明确外部
      // 精确:到折线的最近距离 + 法线
      let best = 1e9, bnx = 0, bny = 1
      for (let s = 0; s < n; s++) {
        const S = segs[s]
        const vx = x - S[0], vy = y - S[1]
        let t = (vx * S[4] + vy * S[5])
        t = Math.min(Math.max(t, 0), S[6])
        const ex = S[0] + S[4] * t - x
        const ey = S[1] + S[5] * t - y
        const d2 = ex * ex + ey * ey
        if (d2 < best) {
          best = d2
          bnx = -ex; bny = -ey   // 指向像素方向(内→外 or 外→内,稍后按符号统一为外向)
        }
      }
      const dmin = Math.sqrt(best) / res
      const inside = pctx.isPointInPath(path, x / res - pad, y / res - pad)
      const len = Math.hypot(bnx, bny) || 1
      // 内部像素:最近边界方向即外向法线;外部像素:反向
      nxA[i] = (inside ? -bnx : bnx) / len
      nyA[i] = (inside ? -bny : bny) / len
      dist[i] = inside ? Math.min(dmin, band) : -dmin
    }
  }
  return { dist, nx: nxA, ny: nyA, W, H, res }
}

const fieldCache = new Map()
export function shapeFieldCached(w, h, r, band, res = 2, pad = 0) {
  const key = [w.toFixed(1), h.toFixed(1), r.toFixed(1), band, res.toFixed(1), pad].join('|')
  let f = fieldCache.get(key)
  if (!f) {
    f = shapeField(w, h, r, band, res, pad)
    fieldCache.set(key, f)
    if (fieldCache.size > 24) fieldCache.delete(fieldCache.keys().next().value)
  }
  return f
}
