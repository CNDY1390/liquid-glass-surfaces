/// <reference types="vite/client" />
import { getSvgPath } from '../src/index.ts'
import './style.css'

const values = { width: 240, height: 240, radius: 48 }
type Dimension = keyof typeof values
const demo = document.querySelector<HTMLElement>('.demo')!
const editor = document.querySelector<HTMLElement>('.shape-editor')!
const preview = document.querySelector<SVGSVGElement>('#preview')!
const shape = document.querySelector<SVGPathElement>('#shape')!
const cssCode = document.querySelector<HTMLElement>('#css-code')!
let svgCode = ''
let scale = 1

function update() {
  values.width = Math.max(80, Math.min(360, Math.round(values.width)))
  values.height = Math.max(80, Math.min(360, Math.round(values.height)))
  values.radius = Math.max(0, Math.min(Math.min(values.width, values.height) / 2, Math.round(values.radius)))
  const { width, height, radius } = values
  const d = getSvgPath({ width, height, cornerRadius: radius })
  scale = Math.min(1, (demo.clientWidth - 132) / width, (demo.clientHeight - 112) / height)
  editor.style.width = width * scale + 'px'
  editor.style.height = height * scale + 'px'
  editor.style.setProperty('--inset', Math.max(12, radius * scale / 2) + 'px')
  for (const key of Object.keys(values) as Dimension[]) {
    document.querySelector<HTMLOutputElement>('#' + key + '-value')!.value = String(values[key])
  }
  preview.setAttribute('viewBox', `0 0 ${width} ${height}`)
  preview.setAttribute('aria-label', `${width} by ${height} pixels, radius ${radius} pixels`)
  shape.setAttribute('d', d)
  // One pixel of padding keeps the exported two-pixel stroke inside the SVG.
  svgCode = `<svg xmlns="http://www.w3.org/2000/svg" width="${width + 2}" height="${height + 2}" viewBox="-1 -1 ${width + 2} ${height + 2}">
  <path d="${d}" fill="none" stroke="#222" stroke-width="2" />
</svg>`
  cssCode.textContent = `.shape {
  width: ${width}px;
  height: ${height}px;
  --continuous-corner-radius: ${radius}px;
  --continuous-corner-border: #222;
  --continuous-corner-border-width: 2px;
}`
}

const directions = { tl: [1, 1], tr: [-1, 1], br: [-1, -1], bl: [1, -1] }
let drag: { button: HTMLElement; key: Dimension; x: number; y: number; value: number; scale: number; pointer: number } | undefined
editor.addEventListener('pointerdown', event => {
  const button = (event.target as Element).closest<HTMLElement>('[data-drag]')
  if (!button || event.button !== 0 || drag) return
  event.preventDefault()
  const key = button.dataset.drag as Dimension
  drag = { button, key, x: event.clientX, y: event.clientY, value: values[key], scale, pointer: event.pointerId }
  button.classList.add('dragging')
  button.setPointerCapture(event.pointerId)
})
editor.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.pointer) return
  const dx = (event.clientX - drag.x) / drag.scale
  const dy = (event.clientY - drag.y) / drag.scale
  const corner = drag.button.dataset.corner as keyof typeof directions | undefined
  let delta = corner ? dx * directions[corner][0] + dy * directions[corner][1]
    : drag.key === 'height' ? -dy : dx
  // The preview stays centered, so an edge moves half as far as its dimension.
  if (drag.button.classList.contains('edge')) delta = 2 * (drag.key === 'height' ? dy : dx)
  values[drag.key] = drag.value + delta
  update()
})
editor.addEventListener('lostpointercapture', () => {
  drag?.button.classList.remove('dragging')
  drag = undefined
})
editor.addEventListener('keydown', event => {
  const button = (event.target as Element).closest<HTMLElement>('[data-drag]')
  if (!button || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
  event.preventDefault()
  const key = button.dataset.drag as Dimension
  values[key] += (['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : -1) * (event.shiftKey ? 10 : 1)
  update()
})

const surfaces = new ResizeObserver(entries => {
  for (const { target } of entries) {
    const element = target as HTMLElement
    const { width, height } = element.getBoundingClientRect()
    const cornerRadius = parseFloat(getComputedStyle(element).getPropertyValue('--corner-radius'))
    element.style.clipPath = `path("${getSvgPath({ width, height, cornerRadius })}")`
    if (element === demo) update()
  }
})
document.querySelectorAll('[data-rounded]').forEach(element => surfaces.observe(element))
update()

const command = document.querySelector<HTMLElement>('#install-command')!
const status = document.querySelector<HTMLElement>('.copy-status')!
const managers = document.querySelectorAll<HTMLButtonElement>('[data-package]')
for (const button of managers) button.addEventListener('click', () => {
  for (const option of managers) option.setAttribute('aria-pressed', String(option === button))
  const manager = button.dataset.package!
  command.textContent = `${manager} ${manager === 'npm' ? 'install' : 'add'} liquid-glass-surfaces@next`
  delete document.querySelector<HTMLElement>('.copy')!.dataset.copied
  status.textContent = ''
})

const glassStage = document.querySelector<HTMLElement>('.glass-stage')!
void import('./glass-demo.ts').then(({ mountDemo }) => mountDemo(glassStage)).catch(error => {
  const status = document.querySelector<HTMLElement>('.glass-error')!
  status.textContent = error instanceof Error ? error.message : String(error)
  status.hidden = false
})

document.addEventListener('click', async event => {
  const button = (event.target as Element).closest<HTMLElement>('[data-copy]')
  if (!button) return
  try {
    const text = button.dataset.copy === 'svg' ? svgCode : document.getElementById(button.dataset.copy!)!.textContent!
    await navigator.clipboard.writeText(text)
    button.dataset.copied = ''
    status.textContent = 'Copied to clipboard'
    setTimeout(() => { delete button.dataset.copied }, 2000)
  } catch {
    status.textContent = 'Copy failed. Select the code to copy it.'
  }
})
