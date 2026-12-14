'use client';

import { asBoolean, asCssLength, asString } from '../../valueResolvers';
import type { TableProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './TableNode.module.css';
import { cx } from 'base/classname';
import { Box } from 'ui/base';

interface Column {
  key: string;
  title: string;
  width?: string;
}

type DataRow = Record<string, unknown>;

export function TableNode({ props, nodeLayoutStyle }: CoreNodeProps<TableProps>) {
  const columns = ((Array.isArray(props.columns) ? props.columns : []) as Column[]).filter(
    (column) => typeof column.key === 'string' && column.key.trim(),
  );
  const data = (Array.isArray(props.data) ? props.data : []) as DataRow[];
  const bordered = asBoolean(props.bordered);
  const stripe = asBoolean(props.stripe);

  return (
    <Box className={styles.tableWrapper} style={nodeLayoutStyle}>
      <Box as="table" className={cx(styles.table, bordered && styles.tableBordered, stripe && styles.tableStripe)}>
        {columns.length > 0 ? (
          <Box as="thead">
            <Box as="tr">
              {columns.map((col) => (
                <Box
                  as="th"
                  key={col.key}
                  className={styles.th}
                  style={col.width ? { width: asCssLength(col.width) || undefined } : undefined}
                >
                  {asString(col.title)}
                </Box>
              ))}
            </Box>
          </Box>
        ) : null}
        {data.length > 0 ? (
          <Box as="tbody">
            {data.map((row) => (
              <Box as="tr" key={typeof row.id === 'string' ? row.id : JSON.stringify(row)}>
                {columns.map((col) => (
                  <Box as="td" key={col.key} className={styles.td}>
                    {row[col.key] != null ? String(row[col.key]) : ''}
                  </Box>
                ))}
              </Box>
            ))}
          </Box>
        ) : null}
      </Box>
    </Box>
  );
}
