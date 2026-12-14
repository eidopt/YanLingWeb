'use client';

import { asBoolean, asString } from '../../valueResolvers';
import type { RadioProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './RadioNode.module.css';
import { Box, Input, Label, Text } from 'ui/base';

export function RadioNode({ props, nodeLayoutStyle }: CoreNodeProps<RadioProps>) {
  const label = asString(props.label);
  const checked = asBoolean(props.checked);
  const disabled = asBoolean(props.disabled);
  const group = asString(props.group);

  return (
    <Label embedded className={styles.field} data-disabled={disabled ? 'true' : undefined} style={nodeLayoutStyle}>
      <Text as="span" className={styles.circle}>
        <Input
          embedded
          type="radio"
          className={styles.input}
          name={group || undefined}
          defaultChecked={checked}
          disabled={disabled}
        />
        <Box as="span" className={styles.dot} />
      </Text>
      {label ? (
        <Text as="span" className={styles.label}>
          {label}
        </Text>
      ) : null}
    </Label>
  );
}
