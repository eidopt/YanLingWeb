'use client';

import { asBoolean } from '../../valueResolvers';
import type { TreeProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './TreeNode.module.css';
import { cx } from 'base/classname';
import { useCallback, useState } from 'react';
import { Box, Text } from 'ui/base';

interface TreeNodeData {
  label: string;
  children?: TreeNodeData[];
}

function TreeItem({
  node,
  depth,
  expandAll,
  path,
}: {
  node: TreeNodeData;
  depth: number;
  expandAll: boolean;
  path: string;
}) {
  const [expanded, setExpanded] = useState(expandAll);
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const childNodes = hasChildren ? (node.children ?? []) : [];

  const toggle = useCallback(() => {
    setExpanded((prev) => !prev);
  }, []);

  return (
    <Box as="li" className={styles.treeItem}>
      <Text
        as="span"
        className={cx(styles.treeLabel, hasChildren && styles.treeLabelBranch)}
        onClick={hasChildren ? toggle : undefined}
        style={{ paddingLeft: `${depth * 16}px` }}
      >
        {hasChildren ? (
          <Box as="span" className={cx(styles.treeArrow, expanded && styles.treeArrowExpanded)} aria-hidden="true" />
        ) : (
          <Box as="span" className={styles.treeLeafDot} aria-hidden="true" />
        )}
        {node.label}
      </Text>
      {hasChildren && expanded ? (
        <Box as="ul" className={styles.treeList}>
          {childNodes.map((child, index) => (
            <TreeItem
              key={`${path}.${child.label}.${JSON.stringify(child.children ?? [])}`}
              node={child}
              depth={depth + 1}
              expandAll={expandAll}
              path={`${path}.${index + 1}`}
            />
          ))}
        </Box>
      ) : null}
    </Box>
  );
}

export function TreeNode({ props, children, nodeLayoutStyle }: CoreNodeProps<TreeProps>) {
  const expandAll = asBoolean(props.expandAll);
  const data = props.data as TreeNodeData | undefined;

  if (data && typeof data === 'object' && typeof data.label === 'string') {
    return (
      <Box className={styles.tree} style={nodeLayoutStyle}>
        <Box as="ul" className={styles.treeList}>
          <TreeItem node={data} depth={0} expandAll={expandAll} path="root" />
        </Box>
      </Box>
    );
  }

  return (
    <Box className={styles.tree} style={nodeLayoutStyle}>
      {children}
    </Box>
  );
}
