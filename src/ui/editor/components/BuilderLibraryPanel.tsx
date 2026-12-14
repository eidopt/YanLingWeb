'use client';

import { DynamicThemeRenderer, RendererErrorBoundary, useDynamicThemeRendererController } from '../../renderer';
import { getComponentDisplayName } from '../displayText';
import { themeLayoutBuilderContent } from '../ThemeLayoutBuilder.content';
import styles from '../ThemeLayoutBuilder.module.css';
import type { LayoutBuilderTheme } from '../types';
import { cx } from 'base/classname';
import { createLibraryPreviewDocument, flattenNodes, type LibraryItem } from 'domain/template';
import { type CSSProperties, type DragEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Dropdown, Text } from 'ui/base';

type BuilderSidebarTab = 'components' | 'templates';

interface BuilderLibraryPanelProps {
  tab: BuilderSidebarTab;
  onTabChange: (tab: BuilderSidebarTab) => void;
  activeTheme: LayoutBuilderTheme;
  templates: LayoutBuilderTheme[];
  activeTemplateId: string;
  libraryItems: LibraryItem[];
  onAddItem: (key: string) => void;
  onApplyTemplate: (themeId: string) => void;
  onLibraryDragStart: (key: string, event: DragEvent<HTMLElement>) => void;
  onLibraryDragEnd: () => void;
}

// Light captions are often extracted from a photo overlay or a dark banner.
function needsDarkBackdrop({ node }: LibraryItem) {
  const text = flattenNodes(node).find((entry) => entry.node.alias === 'core.text');
  const style = text?.node.props?.style as CSSProperties | undefined;
  const color = typeof style?.color === 'string' ? style.color.trim() : undefined;
  if (!color || !/^#([a-f0-9]{3,4}|[a-f0-9]{6}|[a-f0-9]{8})$/i.test(color)) {
    return color === 'white';
  }
  const rgb =
    color.length <= 5
      ? color
          .slice(1, 4)
          .split('')
          .map((digit) => digit + digit)
          .join('')
      : color.slice(1, 7);
  const [red, green, blue] = [0, 2, 4].map((offset) => parseInt(rgb.slice(offset, offset + 2), 16));
  return red * 0.299 + green * 0.587 + blue * 0.114 > 170;
}

function LibraryCard({
  item,
  activeTheme,
  onAddItem,
  onLibraryDragStart,
  onLibraryDragEnd,
}: Pick<BuilderLibraryPanelProps, 'activeTheme' | 'onAddItem' | 'onLibraryDragStart' | 'onLibraryDragEnd'> & {
  item: LibraryItem;
}) {
  const { node } = item;
  const name = getComponentDisplayName(node.alias, node.meta?.displayName ?? node.alias);
  const layoutDocument = useMemo(
    () => createLibraryPreviewDocument(activeTheme.layoutDocument, item),
    [activeTheme.layoutDocument, item],
  );
  const previewRef = useRef<HTMLDivElement | null>(null);
  const dragImageRef = useRef<HTMLDivElement | null>(null);
  const rendererController = useDynamicThemeRendererController({
    layoutDocument,
    runtime: activeTheme.runtime,
    screenPreset: 'mobile',
  });

  useEffect(
    () => () => {
      dragImageRef.current?.remove();
      dragImageRef.current = null;
    },
    [],
  );

  function removeDragImage() {
    dragImageRef.current?.remove();
    dragImageRef.current = null;
  }

  function handleDragStart(event: DragEvent<HTMLElement>) {
    const previewElement = previewRef.current;
    if (previewElement) {
      removeDragImage();

      const rect = previewElement.getBoundingClientRect();
      const dragImage = previewElement.cloneNode(true) as HTMLDivElement;
      dragImage.classList.add(styles.libraryPreviewDragImage);
      dragImage.style.width = `${rect.width}px`;
      dragImage.style.height = `${rect.height}px`;
      document.body.appendChild(dragImage);
      event.dataTransfer.setDragImage(dragImage, rect.width / 2, rect.height / 2);
      dragImageRef.current = dragImage;
    }

    onLibraryDragStart(item.key, event);
  }

  function handleDragEnd() {
    removeDragImage();
    onLibraryDragEnd();
  }

  return (
    <Box
      as="article"
      role="button"
      tabIndex={0}
      aria-label={`添加${name} ${node.meta?.displayName ?? ''}`}
      onClick={() => onAddItem(item.key)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onAddItem(item.key);
        }
      }}
      className={styles.libraryCard}
      draggable
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <Box className={styles.libraryCardHeader}>
        <Text as="strong" size="sm" weight="bold">
          {name}
        </Text>
        <Box as="span" aria-hidden="true">
          ＋
        </Box>
      </Box>
      <Box
        ref={previewRef}
        className={cx(styles.libraryPreview, needsDarkBackdrop(item) && styles.libraryDarkBackdrop, 'app-render-scope')}
        style={activeTheme.runtime.cssVars}
      >
        <Box inert className={styles.libraryScale}>
          <RendererErrorBoundary resetKeys={[item.key, activeTheme.id]}>
            <DynamicThemeRenderer controller={rendererController} />
          </RendererErrorBoundary>
        </Box>
      </Box>
    </Box>
  );
}

function TemplateCard({
  template,
  isActive,
  onApply,
}: {
  template: LayoutBuilderTheme;
  isActive: boolean;
  onApply: () => void;
}) {
  const rendererController = useDynamicThemeRendererController({
    layoutDocument: template.layoutDocument,
    runtime: template.runtime,
    screenPreset: 'mobile',
  });

  return (
    <Box
      role="button"
      tabIndex={0}
      className={cx(styles.templateCard, isActive && styles.templateCardActive)}
      onClick={onApply}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          onApply();
        }
      }}
    >
      <Box className={styles.templateCardHeader}>
        <Text as="strong" size="sm" weight="bold">
          {template.name}
        </Text>
        <Box as="span" className={styles.templateBadge}>
          {template.tagline}
        </Box>
      </Box>

      <Box className={styles.templateThumbnail}>
        <Box className={styles.templateThumbnailScale} style={template.runtime.cssVars}>
          <RendererErrorBoundary resetKeys={[template.id]}>
            <DynamicThemeRenderer controller={rendererController} />
          </RendererErrorBoundary>
        </Box>
      </Box>
    </Box>
  );
}

export function BuilderLibraryPanel({
  tab,
  onTabChange,
  activeTheme,
  templates,
  activeTemplateId,
  libraryItems,
  onAddItem,
  onApplyTemplate,
  onLibraryDragStart,
  onLibraryDragEnd,
}: BuilderLibraryPanelProps) {
  const [pageId, setPageId] = useState(activeTheme.layoutDocument.defaultPageId);
  const items = libraryItems.filter((item) => item.pageId === pageId);

  return (
    <Box as="aside" className={cx(styles.panel, styles.sidebarPanel)}>
      <Box className={styles.sidebarStickyTop}>
        <Box className={styles.sidebarTabs}>
          <Button
            type="button"
            onClick={() => onTabChange('components')}
            fullWidth
            size="sm"
            variant={tab === 'components' ? 'tab-active' : 'tab'}
          >
            {themeLayoutBuilderContent.sidebar.componentsTab}
          </Button>
          <Button
            type="button"
            onClick={() => onTabChange('templates')}
            fullWidth
            size="sm"
            variant={tab === 'templates' ? 'tab-active' : 'tab'}
          >
            {themeLayoutBuilderContent.sidebar.templatesTab}
          </Button>
        </Box>
      </Box>

      <Box className={styles.sidebarContent} key={tab === 'components' ? pageId : 'templates'}>
        {tab === 'templates' ? (
          <Box className={styles.templateList}>
            {templates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                isActive={template.id === activeTemplateId}
                onApply={() => onApplyTemplate(template.id)}
              />
            ))}
          </Box>
        ) : (
          <>
            <Box className={styles.componentTabHeader}>
              <Dropdown
                aria-label="组件来源页面"
                size="sm"
                value={pageId}
                onValueChange={setPageId}
                options={activeTheme.layoutDocument.pages.map((page) => ({ value: page.id, label: page.name }))}
              />
              <Text size="sm">点击添加到当前页，或拖到指定位置</Text>
            </Box>
            <Box className={styles.libraryList}>
              {!items.length && <Text size="sm">此页暂无组件</Text>}
              {[
                ...items.filter(({ node }) => node.children?.length),
                ...items.filter(({ node }) => !node.children?.length),
              ].map((item) => (
                <LibraryCard
                  key={item.key}
                  item={item}
                  activeTheme={activeTheme}
                  onAddItem={onAddItem}
                  onLibraryDragStart={onLibraryDragStart}
                  onLibraryDragEnd={onLibraryDragEnd}
                />
              ))}
            </Box>
          </>
        )}
      </Box>
    </Box>
  );
}
