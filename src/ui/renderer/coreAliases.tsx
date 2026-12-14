'use client';

import type { LayoutNodeFrame, LayoutNodeLayout } from '../layout/types';
import { resolveCoreComponentRenderer } from './components/registry';
import { resolveNodeStyle } from './styleResolvers';
import type { ThemeRuntime } from './types';
import { normalizeRpxUnits } from '@shared/theme-layout/lengthUnits';
import type { CSSProperties, ReactNode } from 'react';

function resolveTemplateStyle(value: unknown): CSSProperties {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  const style: CSSProperties = {};

  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string' || typeof item === 'number') {
      style[key as keyof CSSProperties] = (typeof item === 'string' ? normalizeRpxUnits(item) : item) as never;
    }
  }

  return style;
}

export function renderCoreAlias(
  runtime: ThemeRuntime,
  alias: string,
  props: Record<string, unknown>,
  children: ReactNode[],
) {
  const applyNodeLayoutStyle = props.__applyNodeLayoutStyle !== false;
  const templateStyle = resolveTemplateStyle(props.style);
  const nodeLayoutStyle: CSSProperties = applyNodeLayoutStyle
    ? {
        ...resolveNodeStyle(
          { layout: props.__layout as LayoutNodeLayout, frame: props.__frame as LayoutNodeFrame | undefined },
          typeof props.__parentAlias === 'string' ? props.__parentAlias : undefined,
        ),
        ...templateStyle,
      }
    : {
        ...((props.__templateStyle as CSSProperties | undefined) ?? {}),
        ...templateStyle,
      };

  const layout = props.__layout as LayoutNodeLayout | undefined;
  if (!applyNodeLayoutStyle && layout) {
    // The shell already resolved the percentage against the parent. Applying
    // it again here would turn a 40% thumbnail into a 16% thumbnail.
    const constraints = resolveNodeStyle({ layout });
    const width = constraints.width;
    if (
      typeof width === 'string' &&
      width.endsWith('%') &&
      (nodeLayoutStyle.width == null || nodeLayoutStyle.width === width)
    ) {
      nodeLayoutStyle.width = '100%';
    }
    // A scrolling inner container also needs the shell's height constraint.
    if (layout.scroll === 'y') {
      nodeLayoutStyle.height ??= constraints.height;
      nodeLayoutStyle.maxHeight ??= constraints.maxHeight;
    }
  }
  const nodeProps = { props, children, nodeLayoutStyle };
  return resolveCoreComponentRenderer(alias)?.({ runtime, ...nodeProps }) ?? null;
}
