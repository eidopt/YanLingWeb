'use client';

import { asString } from '../../valueResolvers';
import type { TimePickerProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './TimePickerNode.module.css';
import { Box, Input } from 'ui/base';

export function TimePickerNode({ props, nodeLayoutStyle }: CoreNodeProps<TimePickerProps>) {
  const value = asString(props.value);
  const placeholder = asString(props.placeholder, '选择时间');

  return (
    <Box className={styles.field} style={nodeLayoutStyle}>
      <Input
        embedded
        type="time"
        className={styles.input}
        defaultValue={value || undefined}
        placeholder={placeholder}
      />
    </Box>
  );
}
