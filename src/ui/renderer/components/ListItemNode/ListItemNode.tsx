'use client';

import { asBoolean, asString } from '../../valueResolvers';
import type { ListItemProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './ListItemNode.module.css';
import { Box, Image, Text } from 'ui/base';

export function ListItemNode({ props, children, nodeLayoutStyle }: CoreNodeProps<ListItemProps>) {
  const title = asString(props.title);
  const description = asString(props.description);
  const note = asString(props.note);
  const arrow = asBoolean(props.arrow);
  const thumb = asString(props.thumb);

  return (
    <Box className={styles.item} style={nodeLayoutStyle}>
      {thumb ? (
        <Box className={styles.thumb}>
          <Image src={thumb} alt="" className={styles.thumbImg} />
        </Box>
      ) : null}
      <Box className={styles.content}>
        {title ? <Box className={styles.title}>{title}</Box> : null}
        {description ? <Box className={styles.description}>{description}</Box> : null}
        {children.length > 0 ? <Box className={styles.children}>{children}</Box> : null}
      </Box>
      {note ? <Box className={styles.note}>{note}</Box> : null}
      {arrow ? (
        <Text as="span" className={styles.arrow} aria-hidden="true">
          &rsaquo;
        </Text>
      ) : null}
    </Box>
  );
}
