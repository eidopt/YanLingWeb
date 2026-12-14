'use client';

import { asString } from '../../valueResolvers';
import type { SearchProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './SearchNode.module.css';
import { Box } from 'ui/base';

export function SearchNode({ props, nodeLayoutStyle }: CoreNodeProps<SearchProps>) {
  return (
    <Box className={styles.search} style={nodeLayoutStyle}>
      {asString(props.value) || asString(props.placeholder)}
    </Box>
  );
}
