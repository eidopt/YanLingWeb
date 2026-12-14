'use client';

import { asString } from '../../valueResolvers';
import type { StatisticProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './StatisticNode.module.css';
import { cx } from 'base/classname';
import { Box, Text } from 'ui/base';

const trendClassMap: Record<string, string> = {
  up: styles.trendUp,
  down: styles.trendDown,
  neutral: styles.trendNeutral,
};

export function StatisticNode({ props, nodeLayoutStyle }: CoreNodeProps<StatisticProps>) {
  const title = asString(props.title);
  const value = asString(props.value);
  const suffix = asString(props.suffix);
  const prefix = asString(props.prefix);
  const tone = asString(props.tone);
  const trend = asString(props.trend);
  const trendClass = trendClassMap[trend] ?? styles.trendNeutral;
  const trendArrow = trend === 'up' ? '↑' : trend === 'down' ? '↓' : '';

  return (
    <Box className={styles.statistic} style={nodeLayoutStyle}>
      {title ? <Box className={styles.title}>{title}</Box> : null}
      <Box className={styles.value} data-tone={tone || undefined}>
        {prefix ? (
          <Text as="span" className={styles.prefix}>
            {prefix}
          </Text>
        ) : null}
        <Text as="span" className={styles.number}>
          {value}
        </Text>
        {suffix ? (
          <Text as="span" className={styles.suffix}>
            {suffix}
          </Text>
        ) : null}
      </Box>
      {trend && trend !== 'neutral' ? (
        <Box className={cx(styles.trend, trendClass)}>
          <Text as="span">{trendArrow}</Text>
        </Box>
      ) : null}
    </Box>
  );
}
