'use client';

import { asBoolean, asCssLength } from '../../valueResolvers';
import type { SidebarProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './SidebarNode.module.css';
import { cx } from 'base/classname';
import type { CSSProperties } from 'react';
import { Box } from 'ui/base';

export function SidebarNode({ props, children, nodeLayoutStyle }: CoreNodeProps<SidebarProps>) {
  const collapsed = asBoolean(props.collapsed);
  const width = asCssLength(props.width, '240px');

  return (
    <Box
      as="aside"
      className={cx(styles.sidebar, collapsed && styles.sidebarCollapsed)}
      style={
        {
          ...nodeLayoutStyle,
          '--sidebar-width': width,
        } as CSSProperties
      }
    >
      {children}
    </Box>
  );
}
