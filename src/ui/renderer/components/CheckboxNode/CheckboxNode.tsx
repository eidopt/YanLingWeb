'use client';

import { asBoolean, asString } from '../../valueResolvers';
import type { CheckboxProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './CheckboxNode.module.css';
import { Box, Input, Label, Text } from 'ui/base';

export function CheckboxNode({ props, nodeLayoutStyle }: CoreNodeProps<CheckboxProps>) {
  const label = asString(props.label);
  const checked = asBoolean(props.checked);
  const disabled = asBoolean(props.disabled);

  return (
    <Label embedded className={styles.field} data-disabled={disabled ? 'true' : undefined} style={nodeLayoutStyle}>
      <Text as="span" className={styles.box}>
        <Input embedded type="checkbox" className={styles.input} defaultChecked={checked} disabled={disabled} />
        <Box as="span" className={styles.checkmark} />
      </Text>
      {label ? (
        <Text as="span" className={styles.label}>
          {label}
        </Text>
      ) : null}
    </Label>
  );
}
