'use client';

import { asString } from '../../valueResolvers';
import type { SpacerProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import { Box } from 'ui/base';

const sizeMap: Record<string, string> = {
  xs: 'var(--app-unit-1)',
  sm: 'var(--app-unit-2)',
  md: 'var(--app-unit-3)',
  lg: 'var(--app-unit-4)',
  xl: 'var(--app-unit-6)',
};

export function SpacerNode({ props, nodeLayoutStyle }: CoreNodeProps<SpacerProps>) {
  const size = asString(props.size, 'md');
  const height = sizeMap[size] ?? size;

  return (
    <Box
      aria-hidden="true"
      style={{
        minHeight: height,
        ...nodeLayoutStyle,
      }}
    />
  );
}
