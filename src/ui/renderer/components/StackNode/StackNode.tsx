'use client';

import { containerStyle } from '../../containerStyle';
import type { StackProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './StackNode.module.css';
import { Box } from 'ui/base';

export function StackNode({ props, children, nodeLayoutStyle }: CoreNodeProps<StackProps>) {
  return (
    <Box
      className={styles.stack}
      data-layout-scroll={(props.__layout as { scroll?: string } | undefined)?.scroll}
      style={containerStyle('stack', props, nodeLayoutStyle)}
    >
      {children}
    </Box>
  );
}
