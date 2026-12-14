'use client';

import { containerStyle } from '../../containerStyle';
import { asString } from '../../valueResolvers';
import type { PanelProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './PanelNode.module.css';
import { cx } from 'base/classname';
import { Box } from 'ui/base';

export function PanelNode({ props, children, nodeLayoutStyle }: CoreNodeProps<PanelProps>) {
  const tone = asString(props.tone, 'default');
  const title = asString(props.title).trim();
  const isAccentTone = tone === 'accent' || tone === 'promo' || tone === 'warm';
  const isSoftTone = tone === 'soft' || tone === 'member' || tone === 'highlight';
  const className = cx(styles.panel, isAccentTone ? styles.panelAccent : isSoftTone ? styles.panelSoft : '');
  const onClick = typeof props.onClick === 'function' ? (props.onClick as () => void) : undefined;

  return (
    <Box
      as="section"
      className={className}
      onClick={onClick}
      data-layout-scroll={(props.__layout as { scroll?: string } | undefined)?.scroll}
      style={{
        ...containerStyle('panel', props, nodeLayoutStyle),
        cursor: nodeLayoutStyle.cursor ?? (onClick ? 'pointer' : undefined),
      }}
    >
      {title ? <Box className={styles.panelTitle}>{title}</Box> : null}
      {children}
    </Box>
  );
}
