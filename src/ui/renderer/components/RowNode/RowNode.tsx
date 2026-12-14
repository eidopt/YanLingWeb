'use client';

import { containerStyle } from '../../containerStyle';
import { asString } from '../../valueResolvers';
import type { RowProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './RowNode.module.css';
import { cx } from 'base/classname';
import { Box } from 'ui/base';

export function RowNode({ props, children, nodeLayoutStyle }: CoreNodeProps<RowProps>) {
  const tone = asString(props.tone);
  const panelClass =
    tone === 'accent'
      ? cx(styles.row, styles.panel, styles.panelAccent)
      : tone === 'panel'
        ? cx(styles.row, styles.panel)
        : cx(styles.row, tone === 'soft' && styles.panelSoft);
  const onClick = typeof props.onClick === 'function' ? (props.onClick as () => void) : undefined;
  return (
    <Box
      className={panelClass}
      onClick={onClick}
      role={onClick ? 'link' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.target === event.currentTarget && event.key === 'Enter') {
                onClick();
              }
            }
          : undefined
      }
      data-layout-scroll={(props.__layout as { scroll?: string } | undefined)?.scroll}
      style={{
        ...containerStyle('row', props, nodeLayoutStyle),
        cursor: nodeLayoutStyle.cursor ?? (onClick ? 'pointer' : undefined),
      }}
    >
      {children}
    </Box>
  );
}
