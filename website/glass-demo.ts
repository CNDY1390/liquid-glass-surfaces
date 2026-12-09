import { createLiquidTabs, type LiquidTabs } from '../src/glass/index.ts'
import { playGlassIntro } from './glass-intro.ts'
import '../src/glass/styles.css'

const labels = ['Home', 'New', 'Radio', 'Library']

// Home, New and Library use Heroicons 24px solid (MIT).
const iconPaths = [
  'M11.47 3.841a.75.75 0 0 1 1.06 0l8.69 8.69a.75.75 0 1 0 1.06-1.061l-8.689-8.69a2.25 2.25 0 0 0-3.182 0l-8.69 8.69a.75.75 0 1 0 1.061 1.06l8.69-8.689Z M12 5.432 l8.159 8.159c.03.03.06.058.091.086v6.198c0 1.035-.84 1.875-1.875 1.875H15a.75.75 0 0 1-.75-.75v-4.5a.75.75 0 0 0-.75-.75h-3a.75.75 0 0 0-.75.75V21a.75.75 0 0 1-.75.75H5.625a1.875 1.875 0 0 1-1.875-1.875v-6.198a2.29 2.29 0 0 0 .091-.086L12 5.432Z',
  'M3 6a3 3 0 0 1 3-3h2.25a3 3 0 0 1 3 3v2.25a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6Zm9.75 0a3 3 0 0 1 3-3H18a3 3 0 0 1 3 3v2.25a3 3 0 0 1-3 3h-2.25a3 3 0 0 1-3-3V6ZM3 15.75a3 3 0 0 1 3-3h2.25a3 3 0 0 1 3 3V18a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-2.25Zm9.75 0a3 3 0 0 1 3-3H18a3 3 0 0 1 3 3V18a3 3 0 0 1-3 3h-2.25a3 3 0 0 1-3-3v-2.25Z',
  'M12 9.5a2.5 2.5 0 0 0-1 4.79V20a1 1 0 1 0 2 0v-5.71a2.5 2.5 0 0 0-1-4.79ZM6.68 6.68a7.52 7.52 0 0 0 0 10.64 1 1 0 1 0 1.41-1.41 5.52 5.52 0 0 1 0-7.82 1 1 0 1 0-1.41-1.41Zm10.64 0a1 1 0 0 0-1.41 1.41 5.52 5.52 0 0 1 0 7.82 1 1 0 1 0 1.41 1.41 7.52 7.52 0 0 0 0-10.64ZM3.86 3.86a11.51 11.51 0 0 0 0 16.28 1 1 0 1 0 1.41-1.41 9.51 9.51 0 0 1 0-13.46 1 1 0 0 0-1.41-1.41Zm16.28 0a1 1 0 0 0-1.41 1.41 9.51 9.51 0 0 1 0 13.46 1 1 0 1 0 1.41 1.41 11.51 11.51 0 0 0 0-16.28Z',
  'M19.952 1.651a.75.75 0 0 1 .298.599V16.303a3 3 0 0 1-2.176 2.884l-1.32.377a2.553 2.553 0 1 1-1.403-4.909l2.311-.66a1.5 1.5 0 0 0 1.088-1.442V6.994l-9 2.572v9.737a3 3 0 0 1-2.176 2.884l-1.32.377a2.553 2.553 0 1 1-1.402-4.909l2.31-.66a1.5 1.5 0 0 0 1.088-1.442V5.25a.75.75 0 0 1 .544-.721l10.5-3a.75.75 0 0 1 .658.122Z',
].map(path => new Path2D(path))

export async function mountDemo(stage: HTMLElement) {
  const artwork = new Image()
  // Cropped from the macOS 27 Light wallpaper, via Beta Profiles.
  artwork.src = `${import.meta.env.BASE_URL}glass-backdrop.webp`
  await artwork.decode()

  const image = stage.querySelector<HTMLCanvasElement>('.glass-backdrop')!
  const mount = stage.querySelector<HTMLElement>('.glass-mount')!
  const context = image.getContext('2d')!

  const tokens = getComputedStyle(stage)
  const height = parseFloat(tokens.getPropertyValue('--glass-height'))
  const accentColor = tokens.getPropertyValue('--glass-accent').trim()
  const resolution = 1.5
  let tabs: LiquidTabs | undefined
  let selected = labels.length - 1
  let stopIntro: (() => void) | undefined
  let introduced = false
  let width = 0
  let painted = false

  function init() {
    const fill = Number(getComputedStyle(stage).getPropertyValue('--glass-stage-fill'))
    const tabWidth = Math.floor(stage.clientWidth * fill / labels.length)
    if (tabWidth < 32 || tabWidth === width) return
    width = tabWidth
    stopIntro?.()
    tabs?.destroy()
    tabs = createLiquidTabs({
      host: mount,
      labels,
      selected,
      tabWidth,
      height: Math.min(height, tabWidth),
      resolution,
      frost: 0.65,
      accentColor,
      theme: 'dark',
      label: 'Media navigation',
      onSelect: index => { selected = index },
      drawIcon(ctx, index, size) {
        ctx.scale(size / 24, size / 24)
        ctx.fill(iconPaths[index], 'evenodd')
      },
      backdrop: {
        element: stage,
        render(width, height) {
          if (image.width === width && image.height === height && painted) return image
          image.width = width
          image.height = height
          painted = true
          const scale = Math.max(width / artwork.naturalWidth, height / artwork.naturalHeight)
          const imageWidth = artwork.naturalWidth * scale
          const imageHeight = artwork.naturalHeight * scale
          context.drawImage(artwork, (width - imageWidth) / 2, (height - imageHeight) / 2, imageWidth, imageHeight)
          return image
        },
      },
    })
    if (!introduced) {
      stopIntro = playGlassIntro(mount.querySelector<HTMLElement>('.liquid-tabs')!, () => {
        introduced = true
      })
    }
  }
  init()
  const observer = new ResizeObserver(init)
  observer.observe(stage)
}
