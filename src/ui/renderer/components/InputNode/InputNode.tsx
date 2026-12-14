'use client';

import { asBoolean, asString } from '../../valueResolvers';
import type { InputProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './InputNode.module.css';
import { Label, Text } from 'ui/base';

export function InputNode({ props, nodeLayoutStyle }: CoreNodeProps<InputProps>) {
  const label = asString(props.label);
  const placeholder = asString(props.placeholder);
  const value = asString(props.value);
  const disabled = asBoolean(props.disabled);

  return (
    <Label embedded className={styles.field} style={nodeLayoutStyle}>
      {label ? (
        <Text as="span" className={styles.label}>
          {label}
        </Text>
      ) : null}
      <Text as="span" className={styles.input} data-disabled={disabled ? 'true' : undefined}>
        {value || placeholder}
      </Text>
    </Label>
  );
}
