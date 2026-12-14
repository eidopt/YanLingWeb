'use client';

import { asString } from '../../valueResolvers';
import type { HtmlProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import { resolveHtmlTag, sanitizeInlineStyle } from '@shared/theme-layout/htmlSafety';
import { normalizeStyleRecordUnits } from '@shared/theme-layout/lengthUnits';
import type { CSSProperties } from 'react';
import { Box } from 'ui/base';

export function HtmlNode({ props, children, nodeLayoutStyle }: CoreNodeProps<HtmlProps>) {
  const safeTag = resolveHtmlTag(asString(props.tag, 'div'));
  const inlineStyle = normalizeStyleRecordUnits(sanitizeInlineStyle(props.style)) as CSSProperties;
  return (
    <Box as={safeTag} style={{ ...nodeLayoutStyle, ...inlineStyle }}>
      {children}
    </Box>
  );
}
