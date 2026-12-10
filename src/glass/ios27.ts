import { getSvgPath } from '../geometry.js'
import { shapeField } from './shape.js'

export interface GlassCapsuleOptions {
  /** Maximum displacement at the rim, in CSS pixels. Defaults to 24. */
  refractionAmount?: number
  /** Disable when a separate renderer supplies highlights, shading and shadow. */
  lighting?: boolean
}

const svgNS = 'http://www.w3.org/2000/svg'
const bevel = 12
const padding = 14

/**
 * Mount a decorative capsule in an empty, sized backdrop layer. Put controls
 * above this layer as siblings. CSS transforms can animate the entire layer.
 * CSS variables --glass-tint-opacity and --glass-blur tune the white veil and blur.
 */
export function createGlassCapsule(host: HTMLElement, options: GlassCapsuleOptions = {}) {
  const layer = document.createElement('div')
  layer.style.cssText = 'display:block;position:relative;width:100%;height:100%;pointer-events:none'
  layer.setAttribute('aria-hidden', 'true')
  const root = layer.attachShadow({ mode: 'open' })
  root.innerHTML = `<style>
    .lens, canvas { position:absolute; pointer-events:none }
    .lens { inset:0; border-radius:999px; background:rgb(255 255 255 / var(--glass-tint-opacity,.47));
      backdrop-filter:blur(var(--glass-blur,.65px)) }
    @supports (backdrop-filter:url(#lens-map)) {
      .lens { backdrop-filter:blur(var(--glass-blur,.65px)) url(#lens-map) }
    }
    svg { position:absolute; width:0; height:0 }
  </style>
  <svg xmlns="${svgNS}" aria-hidden="true"><filter id="lens-map" x="0" y="0"
    filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
    <feImage x="0" y="0" preserveAspectRatio="none" result="map"/>
    <feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G"/>
  </filter></svg><div class="lens"></div>`
  const lens = root.querySelector<HTMLElement>('.lens')!
  const filter = root.querySelector('filter')!
  const map = root.querySelector('feImage')!
  const displace = root.querySelector('feDisplacementMap')!
  const lightingCanvas = options.lighting === false ? null : document.createElement('canvas')
  if (lightingCanvas) root.append(lightingCanvas)

  function setRefractionAmount(amount: number) {
    if (!Number.isFinite(amount) || amount < 0) throw new RangeError('Expected non-negative refraction')
    displace.setAttribute('scale', String(2 * amount))
  }

  function resize(width: number, height: number) {
    if (width <= 0 || height <= 0) return
    const radius = Math.min(width, height) / 2
    lens.style.clipPath = 'path("' + getSvgPath({ width, height, cornerRadius: radius }) + '")'
    const density = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 1)))
    const pad = lightingCanvas ? padding : 0
    const field = shapeField(width, height, radius, lightingCanvas ? 50 : bevel, density, pad)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, field.W - 2 * pad * density)
    canvas.height = Math.max(1, field.H - 2 * pad * density)
    const ctx = canvas.getContext('2d')!
    const pixels = ctx.createImageData(canvas.width, canvas.height)
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y + pad * density) * field.W + x + pad * density
        const t = 1 - Math.min(1, Math.max(0, field.dist[i] / bevel))
        const bend = 127 * (1 - Math.sqrt(1 - t * t))
        const p = (y * canvas.width + x) * 4
        pixels.data[p] = 128 - bend * field.nx[i]
        pixels.data[p + 1] = 128 - bend * field.ny[i]
        pixels.data[p + 2] = 128
        pixels.data[p + 3] = 255
      }
    }
    ctx.putImageData(pixels, 0, 0)
    for (const node of [filter, map]) {
      node.setAttribute('width', String(width))
      node.setAttribute('height', String(height))
    }
    map.setAttribute('href', canvas.toDataURL())
    if (lightingCanvas) drawLighting(lightingCanvas, width, height, field)
  }

  setRefractionAmount(options.refractionAmount ?? 24)
  host.append(layer)
  const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.width, entry.contentRect.height))
  observer.observe(layer)
  return { setRefractionAmount, destroy() { observer.disconnect(); layer.remove() } }
}

// Resting iOS 27 profile fitted to the white and light-gray device references.
// The black shoulder, additive white reflection and outside contour share one
// signed distance field. Scrolling only recomposites the backdrop underneath.
function drawLighting(canvas: HTMLCanvasElement, w: number, h: number, field: ReturnType<typeof shapeField>) {
  canvas.width = field.W
  canvas.height = field.H
  canvas.style.cssText = `left:${-padding}px;top:${-padding}px;width:${w+2*padding}px;height:${h+2*padding}px`
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(field.W, field.H)
  // The white reference settles at 253/255 through the centre. Only the rim
  // can use the nearest edge's normal: that normal flips on the medial axis.
  const faceDepth = Math.min(24, w / 2, h / 2)
  for (let i = 0; i < field.dist.length; i++) {
    const depth = field.dist[i]
    const ny = field.ny[i]
    const pole = Math.abs(ny)
    const inside = Math.max(0, depth)
    const shoulder = Math.max(-ny, 0) ** .942 + .51 * (1 - pole)
    const t = Math.max(0, Math.min(1, 2 * inside / faceDepth - 1))
    const rimWeight = 1 - t * t * (3 - 2 * t)
    const edgeShade = 20 * shoulder * Math.exp(-((inside / 20) ** 2)) + 2 * Math.max(ny, 0)
    const shade = (2 + rimWeight * (edgeShade - 2)) / 255
    const sheen = rimWeight * Math.min(1, (250 * (ny > 0 ? 2 : 1) * pole ** 5.136 * Math.exp(-inside / .23)
      + 9.764 * (ny > 0 ? 1.679 : 1) * pole ** 12 * Math.exp(-inside / 1.333)
      + 21.53 * Math.max(-ny, 0) * Math.exp(-inside / 8.24)) / 255)
    const coverage = Math.max(0, Math.min(1, depth * field.res + .5))
    const contour = depth <= 0 ? (.348 - .236 * pole ** 2) * Math.exp(-(((-depth - .258) / .258) ** 2)) : 0
    const shadow = .00625 * (1 - Math.tanh((-depth - 8.2 * ny) / 3.47))
    const alpha = coverage * Math.max(shade, sheen) + (1 - coverage) * (contour + (1 - contour) * shadow)
    const white = alpha > 0 ? 255 * coverage * sheen / alpha : 0
    const p = i * 4
    image.data[p] = image.data[p + 1] = image.data[p + 2] = white
    image.data[p + 3] = 255 * alpha
  }
  ctx.putImageData(image, 0, 0)
}
