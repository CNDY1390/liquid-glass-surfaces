// WebGL adaptation of the layered backdrop in Kyant0/AndroidLiquidGlass b18eb0ff.
import { mix } from './springs.js'
import { shapeFieldCached, shapePath2D } from './shape.js'

const SHAPE_PAD = 6

const VERT = `#version 300 es
layout(location=0) in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0., 1.); }`

const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2  uRegion;
uniform vec2  uResV;
uniform float uDevH;
uniform sampler2D uEnv;
uniform sampler2D uEnvBlur;
uniform sampler2D uLabels;
uniform sampler2D uBarShape;
uniform sampler2D uInnerBarShape;
uniform sampler2D uPillShape;
uniform vec2  uLabelsOrigin;
uniform vec2  uLabelsSize;
uniform float uLabelPad, uTabWidth, uTabCount;
uniform float uCapturedContentScale;
uniform vec4  uCaptureTint;
uniform float uShift;
uniform float uPress, uContourOpacity;

uniform vec2  uBarCenter;
uniform vec2  uBarHalf;
uniform float uBarScale;
uniform float uBarLensH, uBarLensA;
uniform vec4  uBarTint;
uniform float uBarSat;
uniform vec2  uInnerBarHalf;
uniform float uInnerBarLensH, uInnerBarLensA;

uniform vec2  uPillCenter;
uniform vec2  uPillHalfBase;
uniform vec2  uPillScale;
uniform float uPillLensH, uPillLensA;
uniform float uChroma;
uniform vec2  uLight;
uniform float uHighlightAlpha, uHighlightFall;
uniform float uHighlightWidth, uHighlightBlur;
uniform float uInteractiveProgress, uInteractiveFlat, uInteractiveRadial, uInteractiveRadiusFactor;
uniform vec4  uPillRest;
uniform vec4  uPillActive;
uniform float uInnerAlpha;
uniform sampler2D uShadows;
uniform float uShadowPad, uShadowY;
uniform float uShadowA;

const float PAD = ${SHAPE_PAD}.0;

float sdRR(vec2 p, vec2 b, float r){
  vec2 d = abs(p) - b + vec2(r);
  return min(max(d.x, d.y), 0.) + length(max(d, 0.)) - r;
}
vec2 gradRR(vec2 p, vec2 b, float r){
  vec2 d = abs(p) - b + vec2(r);
  if (d.x >= 0. || d.y >= 0.) return sign(p) * normalize(max(d, 0.) + 1e-6);
  float gx = step(d.y, d.x);
  return sign(p) * vec2(gx, 1. - gx);
}
float circleMap(float x){ return 1. - sqrt(max(0., 1. - x * x)); }

vec2 refractionGradient(vec2 p, vec2 halfSize){
  float radius = min(halfSize.y * 1.5, min(halfSize.x, halfSize.y));
  vec2 grad = gradRR(p, halfSize, radius);
  float magnitude = length(grad);
  return magnitude > 0. ? grad / magnitude : grad;
}

vec2 lensOffset(float sd, vec2 grad, float H, float A){
  if (-sd >= H || H <= 0.) return vec2(0.);
  float d = circleMap(1. - (-min(sd, 0.)) / H) * A;
  return d * grad;
}
vec3 vibrancy(vec3 c, float s){
  float l = dot(c, vec3(.2126, .7152, .0722));
  return clamp(mix(vec3(l), c, s), 0., 1.);
}
float highlightBand(float t){
  float aa = .5 / max(min(uResV.x, uResV.y), 1.);
  float width = max(uHighlightWidth, aa);
  float blur = max(uHighlightBlur, aa * .5);
  float inside = smoothstep(-aa, aa, t);
  float core = 1. - smoothstep(width, width + aa, t);
  float halo = exp(-.5 * pow(max(t - width, 0.) / blur, 2.));
  return inside * max(core, halo);
}
float rimLight(vec2 local, vec2 halfSize, float depth){
  float gradRadius = min(halfSize.y * 1.5, min(halfSize.x, halfSize.y));
  vec2 normal = gradRR(local, halfSize, gradRadius);
  float facing = pow(abs(dot(normal, uLight)), uHighlightFall);
  return facing * highlightBand(depth) * uHighlightAlpha;
}
float interactiveGlow(vec2 p, vec2 center, float minDimension){
  float radius = minDimension * uInteractiveRadiusFactor;
  float radial = smoothstep(radius, radius * .5, distance(p, center));
  return uInteractiveProgress * (uInteractiveFlat + uInteractiveRadial * radial);
}

vec3 shapeAt(sampler2D tex, vec2 local, vec2 half_){
  vec2 uv = (local + half_ + vec2(PAD)) / (2. * (half_ + vec2(PAD)));
  vec4 v = texture(tex, clamp(uv, 0., 1.));
  return v.rgb;
}

// Coverage spans one output pixel, independent of CSS zoom and DPR.
float coverage(vec3 shape, vec2 scale){
  float aa = max(.5 * length(shape.yz / (uResV * scale)), 1e-5);
  return smoothstep(-aa, aa, shape.x);
}
// Half a CSS pixel, measured along the scaled continuous-corner normal.
float outsideRim(vec3 shape, vec2 scale, float mask){
  shape.x += .5 * length(shape.yz / scale);
  return uContourOpacity * max(coverage(shape, scale) - mask, 0.);
}
float shadowAt(vec2 local, float frame){
  vec2 uv = (local + uPillHalfBase + vec2(uShadowPad)) / (2. * (uPillHalfBase + vec2(uShadowPad)));
  if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) return 0.;
  vec2 tile = vec2(mod(frame, 5.), floor(frame / 5.));
  return texture(uShadows, (tile + uv) / vec2(5., 4.)).a;
}

vec3 sampleEnv(vec2 p){
  vec2 uv = clamp(p / uRegion, 0., 1.);
  return texture(uEnv, uv).rgb;
}
vec3 sampleEnvBlur(vec2 p){
  vec2 uv = clamp(p / uRegion, 0., 1.);
  return texture(uEnvBlur, uv).rgb;
}
vec4 sampleLabels(vec2 p){
  vec2 uv = (p - (uLabelsOrigin + vec2(uShift, 0.))) / uLabelsSize;
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return vec4(0.);
  return texture(uLabels, uv);
}
vec4 sampleVisibleLabels(vec2 p){
  vec2 center = uBarCenter + vec2(uShift, 0.);
  return sampleLabels(center + (p - center) / uBarScale);
}
vec4 sampleCapturedLabels(vec2 p){
  vec2 contentOrigin = uLabelsOrigin + vec2(uShift + uLabelPad, uLabelPad);
  float localX = p.x - contentOrigin.x;
  float index = clamp(floor(localX / uTabWidth), 0., uTabCount - 1.);
  vec2 center = contentOrigin + vec2((index + .5) * uTabWidth, (uLabelsSize.y - 2. * uLabelPad) * .5);
  vec2 source = center + (p - center) / uCapturedContentScale;
  vec4 label = sampleLabels(source);
  // LiquidBottomTab clips its scaled content with Capsule().
  float clip = coverage(shapeAt(uPillShape, p - center, uPillHalfBase), vec2(1.));
  return vec4(uCaptureTint.rgb, label.a * uCaptureTint.a * clip);
}
vec3 capturedSceneAt(vec2 p){
  vec3 col = sampleEnv(p);
  vec2 bc = uBarCenter + vec2(uShift, 0.);
  vec2 bl = p - bc;
  vec3 bs = shapeAt(uInnerBarShape, bl, uInnerBarHalf);
  float mB = coverage(bs, vec2(1.));
  if (mB > 0.) {
    float sdB = sdRR(bl, uInnerBarHalf, uInnerBarHalf.y);
    vec2 g = refractionGradient(bl, uInnerBarHalf);
    vec2 off = lensOffset(sdB, g, uInnerBarLensH, -uInnerBarLensA);
    vec3 bcol = vibrancy(sampleEnvBlur(p + off), uBarSat);
    bcol = mix(bcol, uBarTint.rgb, uBarTint.a);
    vec2 interactiveCenter = uPillCenter + vec2(uShift, 0.);
    bcol = min(bcol + interactiveGlow(p, interactiveCenter, uInnerBarHalf.y * 2.), vec3(1.));
    col = mix(col, bcol, mB);
  }
  vec4 label = sampleCapturedLabels(p);
  col = mix(col, label.rgb, label.a);
  return min(col + rimLight(bl, uInnerBarHalf, bs.x) * uPress * mB, vec3(1.));
}

void main(){
  vec2 p = vec2(gl_FragCoord.x / uResV.x, (uDevH - gl_FragCoord.y) / uResV.y);
  vec4 acc = vec4(0.);
  vec2 bc = uBarCenter + vec2(uShift, 0.);
  vec2 bl = (p - bc) / uBarScale;
  vec3 bs = shapeAt(uBarShape, bl, uBarHalf);
  float mB = coverage(bs, vec2(uBarScale));
  float barRim = outsideRim(bs, vec2(uBarScale), mB);
  acc.a = barRim;
  if (mB > 0.) {
    float sdB = sdRR(bl, uBarHalf, uBarHalf.y);
    vec2 g = refractionGradient(bl, uBarHalf);
    vec2 off = lensOffset(sdB, g, uBarLensH, -uBarLensA) * uBarScale;
    vec3 bcol = vibrancy(sampleEnvBlur(p + off), uBarSat);
    bcol = mix(bcol, uBarTint.rgb, uBarTint.a);
    vec2 interactiveCenter = uPillCenter + vec2(uShift, 0.);
    bcol = min(bcol + interactiveGlow(p, interactiveCenter, uBarHalf.y * 2.), vec3(1.));
    // The visible row uses Kyant's DefaultHighlight, even before a press.
    bcol = min(bcol + rimLight(bl, uBarHalf, bs.x), vec3(1.));
    acc = vec4(bcol * mB, mB + barRim);
  }
  vec4 visibleLabel = sampleVisibleLabels(p);
  acc.rgb = visibleLabel.rgb * visibleLabel.a + acc.rgb * (1. - visibleLabel.a);
  acc.a = visibleLabel.a + acc.a * (1. - visibleLabel.a);
  vec2 pc = uPillCenter + vec2(uShift, 0.);
  vec2 q = (p - pc) / uPillScale;
  vec3 ps = shapeAt(uPillShape, q, uPillHalfBase);
  float mP = coverage(ps, uPillScale);
  if (uShadowA > 0.002) {
    float sh = shadowAt(q - vec2(0., uShadowY), 17.) * uShadowA * (1. - mP);
    acc.rgb *= 1. - sh;
    acc.a = sh + acc.a * (1. - sh);
  }
  float pillRim = outsideRim(ps, uPillScale, mP) * uPress;
  acc.rgb *= 1. - pillRim;
  acc.a = pillRim + acc.a * (1. - pillRim);
  if (mP > 0.) {
    float sdP = sdRR(q, uPillHalfBase, uPillHalfBase.y);
    // Geometry scales with the pill. Backdrop sampling remains in screen coordinates.
    vec2 g = refractionGradient(q, uPillHalfBase);
    vec2 off = lensOffset(sdP, g, uPillLensH, -uPillLensA) * uPillScale;
    vec3 glass;
    if (uPillLensH <= 0. || -sdP >= uPillLensH) {
      glass = capturedSceneAt(p);
    } else {
      vec2 rc = p + off;
      float dispersionIntensity = uChroma
        * ((q.x * q.y) / (uPillHalfBase.x * uPillHalfBase.y));
      vec2 dv = off * dispersionIntensity;
      vec3 cRed    = capturedSceneAt(rc + dv);
      vec3 cOrange = capturedSceneAt(rc + dv * (2./3.));
      vec3 cYellow = capturedSceneAt(rc + dv * (1./3.));
      vec3 cGreen  = capturedSceneAt(rc);
      vec3 cCyan   = capturedSceneAt(rc - dv * (1./3.));
      vec3 cBlue   = capturedSceneAt(rc - dv * (2./3.));
      vec3 cPurple = capturedSceneAt(rc - dv);
      glass = vec3(
        cRed.r / 3.5 + cOrange.r / 3.5 + cYellow.r / 3.5 + cPurple.r / 7.,
        cOrange.g / 7. + cYellow.g / 3.5 + cGreen.g / 3.5 + cCyan.g / 3.5,
        cCyan.b / 3. + cBlue.b / 3. + cPurple.b / 3.
      );
    }

    glass = mix(glass, uPillRest.rgb, uPillRest.a);
    glass = mix(glass, uPillActive.rgb, uPillActive.a);

    float frame = uPress * 16.;
    float inner = mix(shadowAt(q, floor(frame)), shadowAt(q, ceil(frame)), fract(frame));
    // Skia Plus clamps before the following layer; inner shadow is drawn last.
    glass = min(glass + rimLight(q, uPillHalfBase, ps.x) * uPress, vec3(1.));
    glass *= 1. - inner * uInnerAlpha;

    acc.rgb = glass * mP + acc.rgb * (1. - mP);
    acc.a = mP + acc.a * (1. - mP);
  }

  outColor = acc;
}`

const parseRGBA = str => {
  const m = str.match(/rgba?\(([^)]+)\)/)
  const p = m[1].split(',').map(Number)
  return [p[0] / 255, p[1] / 255, p[2] / 255, p[3] ?? 1]
}
const mix4 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)]

export function createWebglRenderer(cfg, dom) {
  const { wrap, buttons: labelEls, resolution, drawIcon, accentColor } = dom
  const M = cfg.glass.pill.dropShadow.blur * 4

  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  wrap.prepend(canvas)
  for (const el of labelEls) el.style.color = 'transparent'

  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false })
  if (!gl) throw new Error('Liquid glass tabs require WebGL2')

  const prog = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(sh))
    gl.attachShader(prog, sh)
    gl.deleteShader(sh)
  }
  gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(prog))
  gl.useProgram(prog)
  const quad = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, quad)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const U = new Map()
  const uni = n => { let l = U.get(n); if (l === undefined) { l = gl.getUniformLocation(prog, n); U.set(n, l) } return l }

  const TEX = {
    env: 0, envBlur: 1, labels: 2, barShape: 3, pillShape: 4,
    innerBarShape: 5, shadows: 6,
  }
  const texs = {}
  function bindTex(name, source, subUpload = false) {
    const unit = TEX[name]
    gl.activeTexture(gl.TEXTURE0 + unit)
    if (!texs[name]) {
      texs[name] = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, texs[name])
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      subUpload = false
    } else {
      gl.bindTexture(gl.TEXTURE_2D, texs[name])
    }
    if (source) {
      if (subUpload) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source)
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    }
  }

  const accent = accentColor && [1, 3, 5].map(i => parseInt(accentColor.slice(i, i + 2), 16) / 255).concat(1)
  const C = {
    barTintL: parseRGBA(cfg.glass.bar.tint.light),
    barTintD: parseRGBA(cfg.glass.bar.tint.dark),
    restL: parseRGBA(cfg.glass.pill.restTint.light),
    restD: parseRGBA(cfg.glass.pill.restTint.dark),
    active: parseRGBA(cfg.glass.pill.activeTint),
    captureL: accent || parseRGBA(cfg.label.captureColors.light),
    captureD: accent || parseRGBA(cfg.label.captureColors.dark),
  }

  let geom = null
  let env = null
  const probe = Object.assign(document.createElement('canvas'), { width: 32, height: 4 })
  const probeCtx = probe.getContext('2d', { willReadFrequently: true })
  let res = 2
  let labelsCanvas = null
  let labelsTextureAllocated = false
  let labelsKey = ''
  let frameKey = ''
  const labelsPad = 10

  const shapeKeys = new Map()
  function shapeTexture(name, w, h, r) {
    const density = Math.ceil(res)
    const key = [w, h, r, density].join(',')
    if (shapeKeys.get(name) === key) return
    const { W, H, dist, nx, ny } = shapeFieldCached(w, h, r, 30, density, SHAPE_PAD)
    const pixels = new Float32Array(W * H * 4)
    for (let i = 0; i < W * H; i++) {
      const j = i * 4
      pixels[j] = dist[i]; pixels[j + 1] = nx[i]; pixels[j + 2] = ny[i]; pixels[j + 3] = 1
    }
    bindTex(name)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.FLOAT, pixels)
    shapeKeys.set(name, key)
  }

  let resX = 2, resY = 2, labelResX = 2, labelResY = 2, lastRect = null, shadowKey = ''
  const shadowPad = Math.ceil(cfg.glass.pill.dropShadow.blur * 3)
  // The inner mask follows upstream: outline minus its downward translation, then blur.
  // Prebake 17 radii and interpolate them; dragging never rebuilds these masks.
  function uploadShadows(g) {
    const key = [g.barW, g.barH, g.pillW, g.pillH, resX, resY].join(',')
    if (key === shadowKey) return
    const w = Math.ceil((g.pillW + 2 * shadowPad) * resX)
    const h = Math.ceil((g.pillH + 2 * shadowPad) * resY)
    const atlas = document.createElement('canvas')
    atlas.width = w * 5; atlas.height = h * 4
    if (Math.max(atlas.width, atlas.height) > gl.getParameter(gl.MAX_TEXTURE_SIZE))
      throw new RangeError('Requested shadow resolution exceeds the GPU texture limit')
    const output = atlas.getContext('2d')
    const mask = document.createElement('canvas')
    mask.width = w; mask.height = h
    const ctx = mask.getContext('2d'), path = shapePath2D(g.pillW, g.pillH, g.pillR)
    for (let i = 0; i <= 17; i++) {
      ctx.resetTransform()
      ctx.clearRect(0, 0, w, h)
      ctx.setTransform(resX, 0, 0, resY, shadowPad * resX, shadowPad * resY)
      ctx.globalCompositeOperation = 'source-over'
      ctx.fill(path)
      const radius = i === 17 ? cfg.glass.pill.dropShadow.blur : cfg.glass.pill.innerShadow.radius * i / 16
      if (i < 17) {
        ctx.globalCompositeOperation = 'destination-out'
        ctx.translate(0, radius)
        ctx.fill(path)
      }
      output.filter = `blur(${radius * resX}px)`
      output.drawImage(mask, (i % 5) * w, Math.floor(i / 5) * h)
    }
    bindTex('shadows', atlas)
    shadowKey = key
  }

  function layout(g, { refreshBackdrop = false } = {}) {
    geom = g
    const rect = wrap.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const density = (window.devicePixelRatio || 1) * resolution
    const scaleX = rect.width / g.barW, scaleY = rect.height / g.barH
    const regionW = g.barW + 2 * M, regionH = g.barH + 2 * M
    const w = Math.ceil(regionW * scaleX * density), h = Math.ceil(regionH * scaleY * density)
    if (Math.max(w, h) > gl.getParameter(gl.MAX_TEXTURE_SIZE))
      throw new RangeError('Requested resolution exceeds the GPU texture limit')
    const sizeChanged = !labelsCanvas || canvas.width !== w || canvas.height !== h
    const previousRect = lastRect
    lastRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height, density }
    if (!sizeChanged) {
      if (refreshBackdrop || rect.left !== previousRect.left || rect.top !== previousRect.top) {
        uploadEnv()
        frameKey = ''
      }
      return
    }
    canvas.width = w
    canvas.height = h
    resX = w / regionW; resY = h / regionH; res = Math.max(resX, resY)
    canvas.style.left = `${-M}px`; canvas.style.top = `${-M}px`
    canvas.style.width = `${regionW}px`; canvas.style.height = `${regionH}px`
    gl.viewport(0, 0, w, h)
    shapeTexture('barShape', g.barW, g.barH, g.barR)
    shapeTexture('innerBarShape', g.barW, g.innerBarH, g.innerBarH / 2)
    shapeTexture('pillShape', g.pillW, g.pillH, g.pillR)
    uploadShadows(g)
    const labelDensity = cfg.motion.pressedScale * cfg.motion.capturedContentScale
    labelResX = resX * labelDensity
    labelResY = resY * labelDensity
    labelsCanvas ??= document.createElement('canvas')
    labelsCanvas.width = Math.ceil((g.innerW + labelsPad * 2) * labelResX)
    labelsCanvas.height = Math.ceil((g.pillH + labelsPad * 2) * labelResY)
    labelsTextureAllocated = false
    labelsKey = ''; frameKey = ''
    uploadEnv()
  }

  function setBackdrop(backdrop) { env = backdrop }

  function uploadEnv() {
    if (!env || !geom) return
    const rect = env.element.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const density = (window.devicePixelRatio || 1) * resolution
    const src = env.render(Math.ceil(rect.width * density), Math.ceil(rect.height * density))
    const sourceW = src.videoWidth || src.naturalWidth || src.width
    const sourceH = src.videoHeight || src.naturalHeight || src.height
    const rx = sourceW / rect.width, ry = sourceH / rect.height
    const view = canvas.getBoundingClientRect()
    const crop = document.createElement('canvas')
    crop.width = canvas.width; crop.height = canvas.height
    const ctx = crop.getContext('2d')
    ctx.drawImage(src, (view.left - rect.left) * rx, (view.top - rect.top) * ry,
      view.width * rx, view.height * ry, 0, 0, crop.width, crop.height)
    bindTex('env', crop)
    // Sample the actual refracted backdrop under the bar, excluding its shadow margin.
    probeCtx.clearRect(0, 0, 32, 4)
    probeCtx.drawImage(crop, M * resX, M * resY, geom.barW * resX, geom.barH * resY, 0, 0, 32, 4)
    const pixels = probeCtx.getImageData(0, 0, 32, 4).data
    let luminance = 0
    for (let i = 0; i < pixels.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const value = pixels[i + c] / 255
        const linear = value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4
        luminance += linear * [.2126, .7152, .0722][c]
      }
    }
    luminance /= 32 * 4
    // WCAG contrast crossover; Apple's exact switching threshold is not public.
    dom.onBackdropTheme?.((luminance + .05) / .05 >= 1.05 / (luminance + .05) ? 'light' : 'dark')
    const blur = document.createElement('canvas')
    blur.width = crop.width; blur.height = crop.height
    const bctx = blur.getContext('2d')
    bctx.filter = `blur(${cfg.glass.bar.blur * res}px)`
    bctx.drawImage(crop, 0, 0)
    bindTex('envBlur', blur)
  }

  const labelLight = parseRGBA(cfg.label.colors.light)
  const labelDark = parseRGBA(cfg.label.colors.dark)
  const cssRgba = c => `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${c[3].toFixed(3)})`

  function updateLabels(s) {
    const g = geom
    const t = s.themeMix
    const { font, fontSize } = getComputedStyle(labelEls[0])
    const key = font + '|' + Math.round(t * 100)
    if (key === labelsKey) return
    labelsKey = key
    const ctx = labelsCanvas.getContext('2d')
    const w = g.innerW + labelsPad * 2
    const h = g.pillH + labelsPad * 2
    ctx.setTransform(labelResX, 0, 0, labelResY, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = font
    ctx.fillStyle = ctx.strokeStyle = cssRgba(mix4(labelLight, labelDark, t))
    const centerY = labelsPad + g.pillH / 2
    const { iconSize, iconGap } = cfg.label
    const labelY = centerY + (drawIcon ? (iconSize + iconGap) / 2 : 0.5)
    for (let i = 0; i < labelEls.length; i++) {
      const centerX = labelsPad + (i + 0.5) * cfg.geometry.tabWidth
      if (drawIcon) {
        const top = centerY - (iconSize + iconGap + parseFloat(fontSize)) / 2
        ctx.save()
        ctx.translate(centerX - iconSize / 2, top)
        drawIcon(ctx, i, iconSize)
        ctx.restore()
      }
      ctx.fillText(labelEls[i].textContent, centerX, labelY)
    }
    bindTex('labels', labelsCanvas, labelsTextureAllocated)
    labelsTextureAllocated = true
  }

  function frame(s) {
    const g = geom
    if (!g || !labelsCanvas) return
    const wr = wrap.getBoundingClientRect()
    if (lastRect && wr.width > 0 && (
      Math.abs(wr.left - lastRect.left) > 0.5
      || Math.abs(wr.top - lastRect.top) > 0.5
      || Math.abs(wr.width - lastRect.width) > 0.1
      || Math.abs(wr.height - lastRect.height) > 0.1
      || (window.devicePixelRatio || 1) * resolution !== lastRect.density)) {
      layout(g)
      frameKey = ''
    }
    const key = [
      s.xCenter.toFixed(2), s.sx.toFixed(4), s.sy.toFixed(4), s.press.toFixed(3),
      s.interactive.toFixed(3), s.themeMix.toFixed(3), s.barShift.toFixed(2),
    ].join('|')
    if (key === frameKey) return
    frameKey = key

    const P = cfg.glass.pill
    const B = cfg.glass.bar
    const t = s.themeMix
    const press = s.press

    updateLabels(s)

    const regionW = g.barW + 2 * M
    const regionH = g.barH + 2 * M
    gl.uniform2f(uni('uRegion'), regionW, regionH)
    gl.uniform2f(uni('uResV'), resX, resY)
    gl.uniform1f(uni('uDevH'), canvas.height)
    gl.uniform1i(uni('uEnv'), TEX.env)
    gl.uniform1i(uni('uEnvBlur'), TEX.envBlur)
    gl.uniform1i(uni('uLabels'), TEX.labels)
    gl.uniform1i(uni('uBarShape'), TEX.barShape)
    gl.uniform1i(uni('uInnerBarShape'), TEX.innerBarShape)
    gl.uniform1i(uni('uPillShape'), TEX.pillShape)
    const lox = Math.round((M + g.pad - labelsPad) * resX) / resX
    const loy = Math.round((M + g.pad - labelsPad) * resY) / resY
    gl.uniform2f(uni('uLabelsOrigin'), lox, loy)
    gl.uniform2f(uni('uLabelsSize'), g.innerW + labelsPad * 2, g.pillH + labelsPad * 2)
    gl.uniform1f(uni('uLabelPad'), labelsPad)
    gl.uniform1f(uni('uTabWidth'), cfg.geometry.tabWidth)
    gl.uniform1f(uni('uTabCount'), labelEls.length)
    gl.uniform1f(uni('uCapturedContentScale'), mix(1, cfg.motion.capturedContentScale, press))
    const captureTint = mix4(C.captureL, C.captureD, t)
    gl.uniform4f(uni('uCaptureTint'), captureTint[0], captureTint[1], captureTint[2], captureTint[3])
    gl.uniform1f(uni('uShift'), s.barShift)
    gl.uniform1f(uni('uPress'), press)
    gl.uniform1f(uni('uContourOpacity'), dom.contourOpacity ?? 0)

    gl.uniform2f(uni('uBarCenter'), M + g.barW / 2, M + g.barH / 2)
    gl.uniform2f(uni('uBarHalf'), g.barW / 2, g.barH / 2)
    gl.uniform1f(uni('uBarScale'), 1 + (cfg.motion.barPressGrow / g.barW) * press)
    gl.uniform1f(uni('uBarLensH'), Math.min(B.refractionHeight, g.barH / 2 - 1))
    gl.uniform1f(uni('uBarLensA'), B.refractionAmount)
    const barTint = mix4(C.barTintL, C.barTintD, t)
    gl.uniform4f(uni('uBarTint'), barTint[0], barTint[1], barTint[2], barTint[3])
    gl.uniform1f(uni('uBarSat'), B.saturation)
    gl.uniform2f(uni('uInnerBarHalf'), g.barW / 2, g.innerBarH / 2)
    gl.uniform1f(uni('uInnerBarLensH'), Math.min(B.refractionHeight, g.innerBarH / 2 - 1) * press)
    gl.uniform1f(uni('uInnerBarLensA'), B.refractionAmount * press)

    gl.uniform2f(uni('uPillCenter'), M + g.pad + s.xCenter, M + g.pad + g.pillH / 2)
    gl.uniform2f(uni('uPillHalfBase'), g.pillW / 2, g.pillH / 2)
    gl.uniform2f(uni('uPillScale'), s.sx, s.sy)
    gl.uniform1f(uni('uPillLensH'), P.refractionHeight * press)
    gl.uniform1f(uni('uPillLensA'), P.refractionAmount * press)
    gl.uniform1f(uni('uChroma'), P.chromatic)
    const H = cfg.glass.highlight
    const I = cfg.glass.interactiveHighlight
    const la = (H.angleDeg * Math.PI) / 180
    gl.uniform2f(uni('uLight'), Math.cos(la), Math.sin(la))
    gl.uniform1f(uni('uHighlightAlpha'), H.alpha)
    gl.uniform1f(uni('uHighlightFall'), H.falloff)
    gl.uniform1f(uni('uHighlightWidth'), H.width)
    gl.uniform1f(uni('uHighlightBlur'), H.blurRadius)
    gl.uniform1f(uni('uInteractiveProgress'), s.interactive)
    gl.uniform1f(uni('uInteractiveFlat'), I.flat)
    gl.uniform1f(uni('uInteractiveRadial'), I.radial)
    gl.uniform1f(uni('uInteractiveRadiusFactor'), I.radiusFactor)

    const rest = mix4(C.restL, C.restD, t)
    rest[3] *= (1 - press)
    gl.uniform4f(uni('uPillRest'), rest[0], rest[1], rest[2], rest[3])
    gl.uniform4f(uni('uPillActive'), C.active[0], C.active[1], C.active[2], C.active[3] * press)
    gl.uniform1f(uni('uInnerAlpha'), P.innerShadow.alpha * press)
    gl.uniform1i(uni('uShadows'), TEX.shadows)
    gl.uniform1f(uni('uShadowPad'), shadowPad)
    gl.uniform1f(uni('uShadowY'), P.dropShadow.y)
    gl.uniform1f(uni('uShadowA'), P.dropShadow.alpha * press)

    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  return {
    layout, frame, setBackdrop,
    destroy() {
      for (const texture of Object.values(texs)) gl.deleteTexture(texture)
      gl.deleteBuffer(quad)
      gl.deleteProgram(prog)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      canvas.remove()
    },
  }
}
