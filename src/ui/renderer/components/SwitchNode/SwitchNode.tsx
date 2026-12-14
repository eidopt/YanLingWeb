'use client';

import { asBoolean, asString } from '../../valueResolvers';
import type { SwitchProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './SwitchNode.module.css';
import { Box, Input, Label, Text } from 'ui/base';

export function SwitchNode({ props, nodeLayoutStyle }: CoreNodeProps<SwitchProps>) {
  const checked = asBoolean(props.checked);
  const disabled = asBoolean(props.disabled);
  const label = asString(props.label);

  return (
    <Label embedded className={styles.field} data-disabled={disabled ? 'true' : undefined} style={nodeLayoutStyle}>
      <Text as="span" className={styles.track}>
        <Input embedded type="checkbox" className={styles.input} defaultChecked={checked} disabled={disabled} />
        <Box as="span" className={styles.thumb} />
      </Text>
      {label ? (
        <Text as="span" className={styles.label}>
          {label}
        </Text>
      ) : null}
    </Label>
  );
}
