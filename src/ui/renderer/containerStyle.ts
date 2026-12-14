import type { LayoutNodeLayout } from '../layout/types';
import { asCssLength, asNumber, asString } from './valueResolvers';
import { normalizeRpxUnits } from '@shared/theme-layout/lengthUnits';
import { MOBILE } from '@shared/theme-layout/mobileLayout';
import type { CSSProperties } from 'react';

type Container = 'row' | 'stack' | 'panel' | 'grid';

/** Structural defaults first. An explicit style (including zero) always wins. */
export function containerStyle(kind: Container, props: Record<string, unknown>, style: CSSProperties): CSSProperties {
  const { scroll } = (props.__layout ?? {}) as LayoutNodeLayout;
  const defaults: CSSProperties = {
    boxSizing: 'border-box',
    minWidth: 0,
    gap: asCssLength(normalizeRpxUnits(props.gap), `${MOBILE.gap}px`),
  };
  if (props.__hasAbsoluteChildren) {
    defaults.position = 'relative';
  }
  if (kind === 'row') {
    defaults.flexDirection = 'row';
    defaults.flexWrap = props.wrap === true ? 'wrap' : 'nowrap';
    defaults.justifyContent = asString(props.justify) || undefined;
    defaults.alignItems = asString(props.align) || undefined;
    if (props.padding !== undefined && !Object.keys(style).some((key) => key.startsWith('padding'))) {
      defaults.padding = asCssLength(normalizeRpxUnits(props.padding));
    }
  } else if (kind === 'stack') {
    defaults.alignItems = asString(props.alignItems) || undefined;
  } else if (kind === 'grid') {
    const columns = Math.max(1, Math.floor(asNumber(props.columns, 2)));
    defaults.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
  }
  if (scroll === 'x' || scroll === 'y') {
    defaults.maxWidth = '100%';
    defaults.overflowX = scroll === 'x' ? 'auto' : 'hidden';
    defaults.overflowY = scroll === 'y' ? 'auto' : 'hidden';
    if (scroll === 'x') {
      defaults.flexWrap = 'nowrap';
      defaults.overscrollBehaviorX = 'contain';
    } else {
      defaults.minHeight = 0;
      defaults.maxHeight = style.height ?? `${MOBILE.scrollHeight}px`;
    }
  }
  return { ...defaults, ...style };
}
