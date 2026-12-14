import {
  DynamicThemeRenderer,
  type DynamicThemeScreenPreset,
  RendererErrorBoundary,
  useDynamicThemeRendererController,
} from '../renderer';
import styles from './ThemePreview.module.css';
import type { ThemeSpec } from 'types/theme.types';
import { Box } from 'ui/base';

interface ThemePreviewProps {
  theme: ThemeSpec;
  screenPreset?: DynamicThemeScreenPreset;
}

export function ThemePreview({ theme, screenPreset = 'mobile' }: ThemePreviewProps) {
  const controller = useDynamicThemeRendererController({
    layoutDocument: theme.layoutDocument,
    runtime: theme.runtime,
    screenPreset,
  });

  return (
    <Box className={styles.root}>
      <RendererErrorBoundary resetKeys={[theme.id, controller.state.activePageId]}>
        <DynamicThemeRenderer controller={controller} />
      </RendererErrorBoundary>
    </Box>
  );
}
