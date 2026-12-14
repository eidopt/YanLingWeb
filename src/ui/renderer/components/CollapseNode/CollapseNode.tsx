'use client';

import { asBoolean, asString } from '../../valueResolvers';
import type { CollapseProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './CollapseNode.module.css';
import { Box, Text } from 'ui/base';

export function CollapseNode({ props, children, nodeLayoutStyle }: CoreNodeProps<CollapseProps>) {
  const title = asString(props.title);
  const expanded = asBoolean(props.expanded);

  return (
    <Box as="details" className={styles.collapse} open={expanded} style={nodeLayoutStyle}>
      <Box as="summary" className={styles.summary}>
        <Text as="span" className={styles.title}>
          {title}
        </Text>
        <Text as="span" className={styles.chevron} aria-hidden="true">
          &rsaquo;
        </Text>
      </Box>
      <Box className={styles.body}>{children}</Box>
    </Box>
  );
}
