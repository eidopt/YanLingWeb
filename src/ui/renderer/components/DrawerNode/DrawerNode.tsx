'use client';

import { asBoolean, asString } from '../../valueResolvers';
import type { DrawerProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './DrawerNode.module.css';
import { Box, Text } from 'ui/base';

export function DrawerNode({ props, children, nodeLayoutStyle }: CoreNodeProps<DrawerProps>) {
  const title = asString(props.title);
  const visible = asBoolean(props.visible, true);
  const placement = asString(props.placement, 'right');

  if (!visible) {
    return null;
  }

  return (
    <Box className={styles.overlay} style={nodeLayoutStyle}>
      <Box className={styles.drawer} data-placement={placement}>
        {title ? (
          <Box className={styles.header}>
            <Text as="span" className={styles.title}>
              {title}
            </Text>
          </Box>
        ) : null}
        <Box className={styles.body}>{children}</Box>
      </Box>
    </Box>
  );
}
