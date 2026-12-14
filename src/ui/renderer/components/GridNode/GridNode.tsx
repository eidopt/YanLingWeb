'use client';

import { containerStyle } from '../../containerStyle';
import type { GridProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './GridNode.module.css';
import { Box } from 'ui/base';

export function GridNode({ props, children, nodeLayoutStyle }: CoreNodeProps<GridProps>) {
  return (
    <Box
      className={styles.grid}
      data-layout-scroll={(props.__layout as { scroll?: string } | undefined)?.scroll}
      style={containerStyle('grid', props, nodeLayoutStyle)}
    >
      {children}
    </Box>
  );
}
