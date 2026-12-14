'use client';

import type { CoreNodeProps } from '../types';
import { Divider } from 'ui/base';

export function DividerNode({ nodeLayoutStyle }: CoreNodeProps) {
  return (
    <Divider
      spacing="u1"
      decorative={false}
      style={{ background: 'var(--panel-border, var(--tpl-border))', ...nodeLayoutStyle }}
    />
  );
}
