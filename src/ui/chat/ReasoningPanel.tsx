'use client';

import styles from './ReasoningPanel.module.css';
import { useState } from 'react';
import { Box, Button, Text } from 'ui/base';

export interface ReasoningPanelProps {
  content: string;
  defaultExpanded?: boolean;
  label?: string;
}

export function ReasoningPanel({ content, defaultExpanded = false, label = 'AI 推理过程' }: ReasoningPanelProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  if (!content) {
    return null;
  }
  return (
    <Box className={styles.container}>
      <Button
        variant="embedded"
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className={styles.toggle}
      >
        {expanded ? '▾' : '▸'} {label} ({content.length} 字)
      </Button>
      {expanded ? (
        <Box className={styles.body}>
          <Text as="pre" className={styles.pre}>
            <Text as="span" size="xs" variant="muted">
              {content}
            </Text>
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}
