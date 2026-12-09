type Point = [x: number, y: number]
type Cursor = 'arrow' | 'openhand' | 'closedhand'

const cursors: Record<Cursor, { path: string; hotspot: Point }> = {
  arrow: { path: 'M5 3 L29 25 L18 26 L23 37 L17 40 L12 28 L5 35 Z', hotspot: [5, 3] },
  openhand: {
    path: 'M16 40 C10 36 7 31 5 26 C3 22 7 19 10 23 L14 27 L11 13 C10 9 15 8 16 12 L19 22 L17 7 C16 3 22 2 23 6 L25 21 L25 9 C25 5 31 5 31 9 L31 22 L33 15 C34 11 39 12 39 16 L38 28 C37 36 32 41 25 42 Z',
    hotspot: [22, 19],
  },
  closedhand: {
    path: 'M17 40 C11 37 6 32 4 27 C2 23 6 20 9 23 L13 26 L10 17 C9 13 14 11 16 15 L18 20 L16 11 C15 7 21 6 23 10 L25 18 L24 10 C24 6 30 7 31 11 L33 19 C32 15 37 14 39 18 C42 25 40 34 35 38 C30 42 23 43 17 40 Z',
    hotspot: [21, 13],
  },
}
const startDelay = 1000
const visibleRatio = 0.6
const exitDuration = 640
const ease = (t: number) => t * t * (3 - 2 * t)
const clamp = (t: number) => Math.min(1, Math.max(0, t))

function glide(from: Point, bend1: Point, bend2: Point, to: Point, t: number): Point {
  const s = 1 - t
  const a = s * s * s
  const b = 3 * s * s * t
  const c = 3 * s * t * t
  const d = t * t * t
  return [
    from[0] * a + bend1[0] * b + bend2[0] * c + to[0] * d,
    from[1] * a + bend1[1] * b + bend2[1] * c + to[1] * d,
  ]
}

export function playGlassIntro(bar: HTMLElement, onClaim: () => void) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  if (reducedMotion.matches) return

  const events = new AbortController()
  const overlay = document.createElement('div')
  overlay.className = 'glass-demo-overlay'
  overlay.setAttribute('aria-hidden', 'true')
  const cursor = document.createElement('div')
  cursor.className = 'glass-demo-cursor'
  overlay.append(cursor)
  const graphic = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  graphic.setAttribute('viewBox', '0 0 44 44')
  const outline = document.createElementNS(graphic.namespaceURI, 'path')
  outline.setAttribute('stroke-width', '2.2')
  outline.setAttribute('stroke-linejoin', 'round')
  graphic.append(outline)
  cursor.append(graphic)

  const pointerId = 741
  let timer: ReturnType<typeof setTimeout>
  let frame = 0
  let ready = false
  let inView = false
  let held = false
  let point: Point = [0, 0]
  let tilt = 0
  let scale = 1
  let visibleCursor: Cursor | undefined
  const emit = (type: string, [x, y]: Point) => bar.dispatchEvent(new PointerEvent(type, {
    bubbles: true, pointerId, pointerType: 'mouse', isPrimary: true,
    clientX: x, clientY: y, button: type === 'pointermove' ? -1 : 0, buttons: held ? 1 : 0,
  }))
  const show = (kind: Cursor, position: Point, angle: number, size = 1) => {
    point = position
    tilt = angle
    scale = size
    const { path, hotspot: [hx, hy] } = cursors[kind]
    if (visibleCursor !== kind) {
      outline.setAttribute('d', path)
      outline.setAttribute('fill', kind === 'arrow' ? '#151515' : '#fff')
      outline.setAttribute('stroke', kind === 'arrow' ? '#fff' : '#151515')
      visibleCursor = kind
    }
    // Keep the click point fixed while the artwork rotates or changes shape.
    const anchor = `${hx / 44 * 100}% ${hy / 44 * 100}%`
    cursor.style.transformOrigin = anchor
    cursor.style.transform = `translate(${position[0]}px,${position[1]}px) translate(${-hx / 44 * 100}%,${-hy / 44 * 100}%) rotate(${angle}deg) scale(${size})`
  }

  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.intersectionRatio >= visibleRatio
    schedule()
  }, { threshold: visibleRatio })
  const disconnect = () => {
    events.abort()
    observer.disconnect()
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    if (held) {
      held = false
      emit('pointercancel', point)
    }
  }
  const stop = () => {
    disconnect()
    overlay.remove()
  }
  const handOff = (event: Event) => {
    if (!event.isTrusted) return
    onClaim()
    disconnect()
    if (!visibleCursor) {
      overlay.remove()
      return
    }
    const from = point, angle = tilt, size = scale
    const direction = from[0] < innerWidth / 2 ? -1 : 1
    const exit = exitPath(from, direction)
    const began = performance.now()
    const leave = (now: number) => {
      const t = clamp((now - began) / exitDuration)
      show('arrow', exit(t), angle * (1 - t), size + (1 - size) * ease(t))
      if (t < 1) frame = requestAnimationFrame(leave)
      else overlay.remove()
    }
    frame = requestAnimationFrame(leave)
  }
  bar.addEventListener('pointerdown', handOff, { capture: true, signal: events.signal })
  bar.addEventListener('keydown', handOff, { capture: true, signal: events.signal })
  if (document.readyState !== 'complete') {
    window.addEventListener('load', schedule, { once: true, signal: events.signal })
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && overlay.isConnected) stop()
    else schedule()
  }, { signal: events.signal })
  window.addEventListener('resize', () => { if (overlay.isConnected) stop() }, { signal: events.signal })
  window.addEventListener('scroll', () => { if (overlay.isConnected) stop() }, { passive: true, signal: events.signal })
  reducedMotion.addEventListener('change', stop, { signal: events.signal })

  function schedule() {
    clearTimeout(timer)
    if (ready && document.readyState === 'complete' && inView && !document.hidden
      && !events.signal.aborted && !overlay.isConnected) {
      timer = setTimeout(start, startDelay)
    }
  }

  function exitPath(from: Point, direction: number) {
    const edge = direction < 0 ? 0 : innerWidth
    const gap = Math.abs(edge - from[0])
    const offset = cursor.offsetWidth
    const bend1: Point = [from[0] + direction * gap * 0.25, from[1] - offset * 0.4]
    const bend2: Point = [edge - direction * gap * 0.3, from[1] + offset * 0.75]
    const to: Point = [edge + direction * offset * 1.5, from[1] + offset]
    return (t: number) => glide(from, bend1, bend2, to, ease(t))
  }

  function start() {
    if (document.hidden || !inView || events.signal.aborted) return
    onClaim()
    observer.disconnect()
    const targets = [...bar.querySelectorAll('button')]
    const center = (element: HTMLElement): Point => {
      const rect = element.getBoundingClientRect()
      return [rect.left + rect.width / 2, rect.top + rect.height / 2]
    }
    const from = center(targets[targets.length - 1])
    const to = center(targets[0])
    document.body.append(overlay)
    const exit = exitPath(to, -1)
    const startTime = performance.now()
    const timing = { arrive: 680, grab: 770, pull: 970, settle: 1830, release: 1990, leave: 2140 }
    function step(now: number) {
      const t = Math.max(0, now - startTime)
      if (t >= timing.leave + exitDuration) return stop()
      frame = requestAnimationFrame(step)
      let kind: Cursor = 'arrow'
      let angle = 0
      if (t < timing.arrive) {
        const p = ease(t / timing.arrive)
        point = glide([innerWidth + 52, from[1] + 76], [from[0] + 148, from[1] + 76], [from[0] + 66, from[1] - 9], from, p)
        angle = 10 * Math.sin(Math.PI * p)
      } else if (t < timing.grab) {
        point = from
        kind = 'openhand'
      } else if (t < timing.release) {
        if (!held) {
          held = true
          emit('pointerdown', from)
        }
        const p = clamp((t - timing.pull) / (timing.settle - timing.pull))
        point = glide(from, [from[0] - (from[0] - to[0]) * 0.2, from[1] + 14], [to[0] + 48, to[1] - 18], to, ease(p))
        emit('pointermove', point)
        angle = -4 - 14 * Math.sin(Math.PI * p)
        kind = 'closedhand'
      } else {
        if (held) {
          emit('pointermove', to)
          held = false
          emit('pointerup', to)
        }
        const p = clamp((t - timing.leave) / exitDuration)
        point = exit(p)
        angle = -12 * Math.sin(Math.PI * ease(p))
        kind = t < timing.leave ? 'openhand' : 'arrow'
      }
      show(kind, point, angle, held ? 0.92 : 1)
    }
    frame = requestAnimationFrame(step)
  }

  observer.observe(bar)
  void document.fonts.ready.then(() => {
    ready = true
    schedule()
  })
  return stop
}
