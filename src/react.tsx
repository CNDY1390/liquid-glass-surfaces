'use client';

import { useLayoutEffect, useState, useRef, useId, useCallback, type ComponentPropsWithRef, type CSSProperties, type Ref, type ElementType } from 'react';
import { getSvgPath } from './geometry.js';

export type SquircleElement = 'div' | 'span' | 'button' | 'a' | 'section' | 'article' | 'aside' | 'p';

export type SquircleProps<T extends SquircleElement = 'div'> = {
  as?: T;
  /** Pixels or a CSS length. Defaults to --continuous-corner-radius, then 0. */
  cornerRadius?: number | string;
  /** Clip content as well as the surface; this also clips outside focus rings. */
  clip?: boolean;
} & Omit<ComponentPropsWithRef<T>, 'as' | 'cornerRadius'>;

/** Optional, size-aware React surface. Import styles.css once in the app. */
export function Squircle<T extends SquircleElement = 'div'>({as, cornerRadius, clip = false, children, style, ref, ...props}: SquircleProps<T>) {
  const tag = as ?? 'div';
  const Host = tag as ElementType;
  if (!['div', 'span', 'button', 'a', 'section', 'article', 'aside', 'p'].includes(tag)) {
    throw new TypeError('Squircle supports div, span, button, a, section, article, aside and p hosts');
  }
  if (typeof cornerRadius === 'number' && !Number.isFinite(cornerRadius)) {
    throw new RangeError('cornerRadius must be finite');
  }
  const host = useRef<HTMLElement | null>(null);
  const probe = useRef<HTMLSpanElement | null>(null);
  const id = 'lgs-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [geometry, setGeometry] = useState<{width:number; height:number; left:number; top:number; path:string} | null>(null);
  const radiusLength = typeof cornerRadius === 'number' ? Math.max(0, cornerRadius) + 'px' : cornerRadius;
  const forwardedRef = ref as Ref<HTMLElement> | undefined;
  const setRef = useCallback((node: HTMLElement | null) => {
    host.current = node;
    if (typeof forwardedRef === 'function') return forwardedRef(node);
    if (forwardedRef) forwardedRef.current = node;
  }, [forwardedRef]);

  useLayoutEffect(() => {
    const element = host.current;
    const measure = probe.current;
    if (!element || !measure || !globalThis.ResizeObserver) return;
    const update = () => {
      const css = getComputedStyle(element);
      const px = (value: string) => Number.parseFloat(value) || 0;
      // CSS dimensions retain subpixels and exclude ancestor transforms.
      const width = px(css.width) + (css.boxSizing === 'border-box' ? 0 : px(css.paddingLeft) + px(css.paddingRight) + px(css.borderLeftWidth) + px(css.borderRightWidth));
      const height = px(css.height) + (css.boxSizing === 'border-box' ? 0 : px(css.paddingTop) + px(css.paddingBottom) + px(css.borderTopWidth) + px(css.borderBottomWidth));
      const radius = px(getComputedStyle(measure).width);
      if (!element.getClientRects().length || !width || !height) { setGeometry(null); return; }
      const path = getSvgPath({width, height, cornerRadius: radius});
      const left = -px(css.borderLeftWidth);
      const top = -px(css.borderTopWidth);
      setGeometry(old => old?.width === width && old.height === height && old.path === path && old.left === left && old.top === top ? old : {width,height,left,top,path});
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element, {box: 'border-box'});
    observer.observe(measure);
    return () => observer.disconnect();
  }, [as, cornerRadius]);

  return <Host {...props} ref={setRef}
    data-lgs-surface="" data-lgs-ready={geometry ? '' : undefined}
    style={{...style, ...(radiusLength ? {'--continuous-corner-radius': radiusLength} : {}),
      ...(clip && geometry ? {clipPath: 'path("' + geometry.path + '")'} : {})} as CSSProperties}>
    <span ref={probe} data-lgs-measure="" aria-hidden="true" />
    {geometry && <svg data-lgs-layer="" aria-hidden="true" focusable="false"
      style={{left: geometry.left, top: geometry.top, width: geometry.width, height: geometry.height}}
      viewBox={'0 0 ' + geometry.width + ' ' + geometry.height} preserveAspectRatio="none">
      <defs><clipPath id={id}><path d={geometry.path}/></clipPath></defs>
      <path data-lgs-cast="" d={geometry.path}/>
    </svg>}
    {geometry && <svg data-lgs-outline="" aria-hidden="true" focusable="false"
      style={{left: geometry.left, top: geometry.top, width: geometry.width, height: geometry.height}}
      viewBox={'0 0 ' + geometry.width + ' ' + geometry.height} preserveAspectRatio="none">
      <path data-lgs-paint="" d={geometry.path} clipPath={'url(#' + id + ')'}/>
    </svg>}
    {children}
  </Host>;
}
