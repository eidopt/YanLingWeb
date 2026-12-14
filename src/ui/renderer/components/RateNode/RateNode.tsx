'use client';

import { asBoolean, asNumber, asString } from '../../valueResolvers';
import type { RateProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './RateNode.module.css';
import { Text } from 'ui/base';

export function RateNode({ props, nodeLayoutStyle }: CoreNodeProps<RateProps>) {
  const value = asNumber(props.value, 0);
  const count = asNumber(props.count, 5);
  const size = asString(props.size);
  const disabled = asBoolean(props.disabled);
  const stars = Array.from({ length: count }, (_, index) => ({
    filled: index < value,
    key: `star-${index + 1}`,
  }));

  return (
    <Text
      as="span"
      className={styles.rate}
      data-disabled={disabled ? 'true' : undefined}
      style={{
        fontSize: size || undefined,
        ...nodeLayoutStyle,
      }}
    >
      {stars.map((star) => (
        <Text as="span" key={star.key} className={star.filled ? styles.starFilled : styles.starEmpty}>
          {star.filled ? '★' : '☆'}
        </Text>
      ))}
    </Text>
  );
}
