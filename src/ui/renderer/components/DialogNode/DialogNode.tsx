'use client';

import { asBoolean, asString } from '../../valueResolvers';
import type { DialogProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './DialogNode.module.css';
import { Box, Button, Text } from 'ui/base';

export function DialogNode({ props, children, nodeLayoutStyle }: CoreNodeProps<DialogProps>) {
  const title = asString(props.title);
  const visible = asBoolean(props.visible, true);
  const confirmText = asString(props.confirmText, '确定');
  const cancelText = asString(props.cancelText, '取消');

  if (!visible) {
    return null;
  }

  return (
    <Box className={styles.overlay} style={nodeLayoutStyle}>
      <Box className={styles.dialog}>
        {title ? (
          <Box className={styles.header}>
            <Text as="span" className={styles.title}>
              {title}
            </Text>
          </Box>
        ) : null}
        <Box className={styles.body}>{children}</Box>
        <Box className={styles.footer}>
          <Button variant="embedded" type="button" className={styles.cancelBtn}>
            {cancelText}
          </Button>
          <Button variant="embedded" type="button" className={styles.confirmBtn}>
            {confirmText}
          </Button>
        </Box>
      </Box>
    </Box>
  );
}
