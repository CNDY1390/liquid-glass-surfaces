import { createLiquidTabs as mount } from './create.js'

export interface LiquidTabsOptions {
  host: HTMLElement
  labels: readonly string[]
  backdrop: {
    element: HTMLElement
    /** Provide the pixels covering element at the requested raster dimensions. */
    render(width: number, height: number): CanvasImageSource
  }
  selected?: number
  theme?: 'light' | 'dark' | 'auto'
  /** Bar height in CSS pixels. Defaults to 64. */
  height?: number
  /** Fixed resting width per tab in CSS pixels. Defaults to 80. */
  tabWidth?: number
  /** Output density multiplier applied on top of display density. Defaults to 2. */
  resolution?: number
  /** Strength of the bar's background blur and tint, from 0 to 1. Defaults to 1. */
  frost?: number
  /** Selected icon and label color as a six-digit sRGB hex color, such as #ffa056. */
  accentColor?: string
  /** Playback rate for programmatic selection. */
  autoSelectSpeed?: number
  /** Opacity of an optional outer contour, from 0 to 1. Defaults to 0. */
  contourOpacity?: number
  /** Accessible name of the tablist. */
  label?: string
  /** Draw an icon in a size × size box. The context origin and ink color are already set. */
  drawIcon?: (context: CanvasRenderingContext2D, index: number, size: number) => void
  onSelect?: (index: number) => void
}

export interface LiquidTabs {
  /** Synchronize the selection without firing onSelect. */
  select(index: number, options?: { animate?: boolean }): void
  setTheme(theme: 'light' | 'dark' | 'auto'): void
  /** Repaint after the backdrop pixels or the component position change. */
  refresh(): void
  destroy(): void
}

export const createLiquidTabs: (options: LiquidTabsOptions) => LiquidTabs = mount
