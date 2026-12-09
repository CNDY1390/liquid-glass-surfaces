// Kyant0/AndroidLiquidGlass b18eb0ff, LiquidBottomTabs and BottomTabsContent.
const nativeBarHeight = 64
const nativeCapsuleHeight = 56
const nativePressedHeight = 78

export function defaults(height, tabWidth, frost = 1) {
  const u = height / nativeBarHeight
  const tintAlpha = 0.4 * frost
  return {
    geometry: { tabWidth, barHeight: height, innerBarHeight: nativeCapsuleHeight * u, barPadding: 4 * u },
    glass: {
      bar: { refractionHeight: 24 * u, refractionAmount: 24 * u, blur: 8 * u * frost, saturation: 1.5,
        tint: { light: `rgba(250,250,250,${tintAlpha})`, dark: `rgba(18,18,18,${tintAlpha})` } },
      highlight: { alpha: 0.5, angleDeg: 45, falloff: 1, width: 0.5 * u, blurRadius: 0.25 * u },
      interactiveHighlight: { flat: 0.08, radial: 0.15, radiusFactor: 1.5 },
      pill: { refractionHeight: 10 * u, refractionAmount: 14 * u, chromatic: 1,
        restTint: { light: 'rgba(0,0,0,0.1)', dark: 'rgba(255,255,255,0.1)' },
        activeTint: 'rgba(0,0,0,0.03)', innerShadow: { alpha: 0.15, radius: 8 * u },
        dropShadow: { alpha: 0.1, blur: 24 * u, y: 4 * u } },
    },
    motion: {
      position: { stiffness: 1000, dampingRatio: 1 },
      pressUp: { stiffness: 1000, dampingRatio: 1 },
      pressDown: { stiffness: 1000, dampingRatio: 1 },
      interactiveHighlight: { stiffness: 300, dampingRatio: 0.5 },
      scaleX: { stiffness: 250, dampingRatio: 0.6 },
      scaleY: { stiffness: 250, dampingRatio: 0.7 },
      velocity: { stiffness: 300, dampingRatio: 0.5 },
      barReturn: { stiffness: 300, dampingRatio: 1 },
      pressedScale: nativePressedHeight / nativeCapsuleHeight, arriveThreshold: 0.025,
      squash: { xGain: 0.75, yGain: 0.25, max: 0.2, vDiv: 10 },
      barShiftMax: 4 * u, barPressGrow: 16 * u, capturedContentScale: 1.2,
    },
    label: { size: 12 * u, iconSize: 28 * u, iconGap: 2 * u,
      captureColors: { light: 'rgb(0,136,255)', dark: 'rgb(0,145,255)' },
      colors: { light: 'rgb(0,0,0)', dark: 'rgb(255,255,255)' },
    },
  }
}
