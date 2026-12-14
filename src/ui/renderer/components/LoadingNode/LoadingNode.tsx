'use client';

import { asString } from '../../valueResolvers';
import type { LoadingProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './LoadingNode.module.css';
import { Box, Text } from 'ui/base';

export function LoadingNode({ props, nodeLayoutStyle }: CoreNodeProps<LoadingProps>) {
  const size = asString(props.size, 'medium');
  const text = asString(props.text);
  const type = asString(props.type, 'spinner');

  return (
    <Box className={styles.loading} data-size={size} style={nodeLayoutStyle}>
      {type === 'skeleton' ? (
        <Box className={styles.skeleton}>
          <Box className={styles.bar} />
          <Box className={styles.bar} />
          <Box className={styles.bar} />
        </Box>
      ) : (
        <Box className={styles.spinner} />
      )}
      {text ? (
        <Text as="span" className={styles.text}>
          {text}
        </Text>
      ) : null}
    </Box>
  );
}
