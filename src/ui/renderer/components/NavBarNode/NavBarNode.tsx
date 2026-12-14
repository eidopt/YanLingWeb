'use client';

import { asBoolean, asString } from '../../valueResolvers';
import type { NavBarProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './NavBarNode.module.css';
import { cx } from 'base/classname';
import { Box, Text } from 'ui/base';

export function NavBarNode({ props, children, nodeLayoutStyle }: CoreNodeProps<NavBarProps>) {
  const title = asString(props.title);
  const subtitle = asString(props.subtitle);
  const leftArrow = asBoolean(props.leftArrow);
  const fixed = asBoolean(props.fixed);
  const transparent = asBoolean(props.transparent);

  return (
    <Box
      as="nav"
      className={cx(styles.navbar, fixed && styles.fixed, transparent && styles.transparent)}
      style={nodeLayoutStyle}
    >
      <Box className={styles.inner}>
        <Box className={styles.left}>
          {leftArrow ? (
            <Text as="span" className={styles.arrow} aria-hidden="true">
              &larr;
            </Text>
          ) : null}
        </Box>
        <Box className={styles.center}>
          {title ? <Box className={styles.title}>{title}</Box> : null}
          {subtitle ? <Box className={styles.subtitle}>{subtitle}</Box> : null}
        </Box>
        <Box className={styles.right} />
      </Box>
      {children.length > 0 ? <Box className={styles.body}>{children}</Box> : null}
    </Box>
  );
}
