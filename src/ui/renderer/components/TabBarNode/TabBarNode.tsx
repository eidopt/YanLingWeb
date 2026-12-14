'use client';

import { asString, asStringArray } from '../../valueResolvers';
import type { TabBarProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './TabBarNode.module.css';
import { Box, Button, Text } from 'ui/base';

const iconPaths = new Map([
  ['首页', 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z'],
  ['订单', 'M5 3h14v18l-4-2-3 2-3-2-4 2ZM9 8h6m-6 5h4'],
  ['我的', 'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0'],
  ['标签', 'M3 3h9l10 10-9 9L3 12ZM8 8h.5'],
  ['购物车', 'M2 4h3l3 12h10l3-9H6M9 20h1m7 0h1'],
  ['时间', 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l4 2'],
  ['点单', 'M4 7h16M6 7l2 14h8l2-14M11 7l1-4h4'],
  ['趋势', 'M3 20h18M4 15l5-6 4 4 7-9m-5 0h5v5'],
  ['分类', 'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z'],
  ['收藏', 'M5 3h14v18l-7-5-7 5Z'],
  ['发布', 'M4 4h16v16H4ZM7 12h10m-5-5v10'],
  ['设置', 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0'],
]);

export function TabBarNode({ props, nodeLayoutStyle }: CoreNodeProps<TabBarProps>) {
  const items = asStringArray(props.items);
  const icons = asStringArray(props.icons);
  const active = asString(props.active);
  const onTabClick = typeof props.onTabClick === 'function' ? (props.onTabClick as (tab: string) => void) : undefined;

  return (
    <Box as="nav" className={styles.tabbar} style={nodeLayoutStyle}>
      {items.map((item, index) => {
        const path = iconPaths.get(icons[index]);
        const isActive = item === active;
        return (
          <Button
            variant="embedded"
            key={item}
            aria-current={isActive ? 'page' : undefined}
            type="button"
            onClick={() => onTabClick?.(item)}
            className={`${styles.item} ${isActive ? styles.itemActive : ''}`}
          >
            {path ? (
              <svg
                aria-hidden="true"
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d={path} />
              </svg>
            ) : icons[index] ? (
              <Text as="span" aria-hidden="true" className={styles.icon}>
                {icons[index]}
              </Text>
            ) : null}
            <Text as="span" className={styles.label}>
              {item}
            </Text>
          </Button>
        );
      })}
    </Box>
  );
}
