'use client';

import { asString, asStringArray } from '../../valueResolvers';
import type { TabsProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './TabsNode.module.css';
import { cx } from 'base/classname';
import { Box, Button } from 'ui/base';

export function TabsNode({ props, nodeLayoutStyle }: CoreNodeProps<TabsProps>) {
  const tabs = asStringArray(props.tabs);
  const activeTab = asString(props.activeTab, tabs[0] ?? '');
  const onTabClick = typeof props.onTabClick === 'function' ? (props.onTabClick as (tab: string) => void) : undefined;

  return (
    <Box className={styles.tabsBar} style={nodeLayoutStyle}>
      {tabs.map((tab) => (
        <Button
          variant="embedded"
          key={tab}
          type="button"
          onClick={() => onTabClick?.(tab)}
          className={cx(styles.tabItem, activeTab === tab && styles.tabItemActive)}
        >
          {tab}
        </Button>
      ))}
    </Box>
  );
}
