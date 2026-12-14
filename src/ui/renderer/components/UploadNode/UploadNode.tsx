'use client';

import { asBoolean, asString } from '../../valueResolvers';
import type { UploadProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './UploadNode.module.css';
import { Box, Input, Text } from 'ui/base';

export function UploadNode({ props, nodeLayoutStyle }: CoreNodeProps<UploadProps>) {
  const accept = asString(props.accept);
  const multiple = asBoolean(props.multiple);
  const actionLabel = asString(props.actionLabel, '点击上传');

  return (
    <Box className={styles.upload} style={nodeLayoutStyle}>
      <Box className={styles.area}>
        <Text as="span" className={styles.icon}>
          +
        </Text>
        <Text as="span" className={styles.label}>
          {actionLabel}
        </Text>
        <Input embedded type="file" className={styles.fileInput} accept={accept || undefined} multiple={multiple} />
      </Box>
    </Box>
  );
}
