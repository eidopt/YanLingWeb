'use client';

import { asBoolean, asString, asStringArray } from '../../valueResolvers';
import type { SelectProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './SelectNode.module.css';
import { Dropdown, Label, Text } from 'ui/base';

export function SelectNode({ props, nodeLayoutStyle }: CoreNodeProps<SelectProps>) {
  const label = asString(props.label);
  const placeholder = asString(props.placeholder);
  const options = asStringArray(props.options);
  const value = asString(props.value);
  const multiple = asBoolean(props.multiple);

  return (
    <Label embedded className={styles.field} style={nodeLayoutStyle}>
      {label ? (
        <Text as="span" className={styles.label}>
          {label}
        </Text>
      ) : null}
      <Dropdown
        embedded
        className={styles.select}
        defaultValue={multiple ? (value ? [value] : []) : value || ''}
        multiple={multiple}
        placeholder={multiple ? undefined : placeholder}
        options={options.map((option) => ({ value: option, label: option }))}
      />
    </Label>
  );
}
