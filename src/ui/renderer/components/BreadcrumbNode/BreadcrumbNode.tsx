'use client';

import { asString, asStringArray } from '../../valueResolvers';
import type { BreadcrumbProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './BreadcrumbNode.module.css';
import { Box, Text } from 'ui/base';

export function BreadcrumbNode({ props, nodeLayoutStyle }: CoreNodeProps<BreadcrumbProps>) {
  const items = asStringArray(props.items);
  const separator = asString(props.separator, '/');

  return (
    <Box as="nav" className={styles.breadcrumb} style={nodeLayoutStyle} aria-label="面包屑导航">
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <Text as="span" key={item} className={styles.crumb}>
            {!isLast ? (
              <Text as="span" className={styles.link}>
                {item}
              </Text>
            ) : (
              <Text as="span" className={styles.current}>
                {item}
              </Text>
            )}
            {!isLast ? (
              <Text as="span" className={styles.separator}>
                {separator}
              </Text>
            ) : null}
          </Text>
        );
      })}
    </Box>
  );
}
