'use client';

import { dynamicThemeRendererContent } from '../../content';
import type { ThemeRuntime } from '../../types';
import { asString, asStringArray } from '../../valueResolvers';
import type { ScreenProps } from '../propsTypes';
import type { CoreNodeProps } from '../types';
import styles from './ScreenNode.module.css';
import { cx } from 'base/classname';
import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react';
import { Box, Text } from 'ui/base';

interface ScreenNodeProps extends CoreNodeProps<ScreenProps> {
  runtime: ThemeRuntime;
}

export function ScreenNode({ runtime, props, children, nodeLayoutStyle }: ScreenNodeProps) {
  const screenPreset =
    props.__screenPreset === 'desktop' ? 'desktop' : props.__screenPreset === 'tablet' ? 'tablet' : 'mobile';
  const surface = asString(props.surface);
  const chrome = asString(props.chrome, surface === 'web' ? 'none' : surface === 'mini-program' ? 'wechat' : 'app');
  const isWebSurface = surface === 'web' || chrome === 'none';
  const isWechatChrome = chrome === 'wechat';
  const isMobileScreen = screenPreset === 'mobile';
  const isTabletScreen = screenPreset === 'tablet';
  const footerChildren: ReactNode[] = [];
  const floatingChildren: ReactNode[] = [];
  const floatingRef = useRef<HTMLDivElement>(null);
  const pins = asStringArray(props.__childPins);
  const hasFloating = pins.includes('floating');
  useEffect(() => {
    const floating = floatingRef.current;
    const body = floating?.parentElement;
    if (!floating || !body || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => {
      body.style.setProperty('--floating-height', floating.offsetHeight + 'px');
    });
    observer.observe(floating);
    return () => observer.disconnect();
  }, [hasFloating]);
  const slots = asStringArray(props.__slots);
  const bodyChildren: { child: ReactNode; row: number; sticky: boolean }[] = [];
  const childRows = Array.isArray(props.__childFlowRows)
    ? props.__childFlowRows.map((value) => (typeof value === 'number' ? value : 0))
    : [];

  children.forEach((child, index) => {
    const slot = slots[index];
    if (slot === 'footer') {
      footerChildren.push(child);
      return;
    }
    if (pins[index] === 'floating') {
      floatingChildren.push(child);
      return;
    }
    bodyChildren.push({ child, row: childRows[index] ?? index + 1, sticky: pins[index] === 'sticky' });
  });

  const groupedBodyChildren = bodyChildren.reduce<{ row: number; children: ReactNode[]; sticky: boolean }[]>(
    (rows, entry) => {
      const targetRow = entry.row || rows.length + 1;
      const currentRow = rows.find((row) => row.row === targetRow && !entry.sticky && !row.sticky);
      if (currentRow) {
        currentRow.children.push(entry.child);
        return rows;
      }
      rows.push({ row: targetRow, children: [entry.child], sticky: entry.sticky });
      return rows;
    },
    [],
  );

  const screenHeight = isWebSurface
    ? undefined
    : isMobileScreen
      ? 'var(--preview-phone-height, var(--screen-height))'
      : isTabletScreen
        ? 'var(--screen-height-tablet)'
        : 'var(--screen-height-desktop)';
  const height = nodeLayoutStyle.height ?? screenHeight;
  return (
    <Box
      as="section"
      className={cx(
        'app-render-scope',
        styles.screen,
        isWebSurface && styles.screenWeb,
        !isWebSurface && isMobileScreen && styles.screenMobile,
        !isWebSurface && isTabletScreen && styles.screenTablet,
        !isWebSurface && screenPreset === 'desktop' && styles.screenDesktop,
      )}
      style={{
        ...(runtime.cssVars as CSSProperties),
        ...nodeLayoutStyle,
        width: nodeLayoutStyle.width ?? (isWebSurface || !isMobileScreen ? '100%' : undefined),
        maxWidth: nodeLayoutStyle.maxWidth ?? (isWebSurface || !isMobileScreen ? '100%' : undefined),
        height,
        maxHeight: nodeLayoutStyle.maxHeight ?? height,
        minHeight: nodeLayoutStyle.minHeight ?? (isWebSurface ? '100%' : isMobileScreen ? undefined : height),
        borderRadius:
          nodeLayoutStyle.borderRadius ??
          (isWebSurface || isMobileScreen ? undefined : 'var(--radius-screen, var(--app-radius-3xl))'),
      }}
    >
      {!isWebSurface ? (
        <Box className={cx(styles.statusBar, isMobileScreen && styles.statusBarMobile)}>
          <Text as="span" className={styles.statusTime}>
            {asString(props.statusTime, '9:41')}
          </Text>
          <Box className={styles.statusIcons}>
            <Text as="span" className={styles.signalIcon} aria-hidden="true">
              <Box as="span" />
              <Box as="span" />
              <Box as="span" />
              <Box as="span" />
            </Text>
            <Text as="span" className={styles.batteryIcon} aria-hidden="true">
              <Box as="span" className={styles.batteryLevel} />
            </Text>
          </Box>
        </Box>
      ) : null}

      {!isWebSurface ? (
        <Box
          className={cx(
            styles.header,
            isMobileScreen && styles.headerMobile,
            isMobileScreen && isWechatChrome && styles.wechat,
          )}
        >
          {props.headerActionLabel || isWechatChrome ? (
            <Box as="span" className={styles.headerGhostPlaceholder} />
          ) : (
            <Box
              as="span"
              className={styles.headerGhost}
              aria-label={asString(props.headerLeftAriaLabel, dynamicThemeRendererContent.headerLeftAriaLabel)}
            />
          )}

          <Text as="strong" className={styles.headerTitle}>
            {asString(props.title)}
          </Text>

          {props.headerActionLabel ? (
            <Text
              as="span"
              className={isWechatChrome && isMobileScreen ? styles.miniProgramCapsuleLabel : styles.headerAction}
            >
              {asString(props.headerActionLabel)}
            </Text>
          ) : isWechatChrome && isMobileScreen ? (
            <Box className={styles.miniProgramCapsule} aria-hidden="true">
              <Box as="span" />
              <Box as="span" />
            </Box>
          ) : (
            <Box
              as="span"
              className={styles.headerGhost}
              aria-label={asString(props.headerRightAriaLabel, dynamicThemeRendererContent.headerRightAriaLabel)}
            />
          )}
        </Box>
      ) : null}

      <Box className={isWebSurface ? styles.webBody : styles.body}>
        <Box
          className={cx(
            styles.viewport,
            isWebSurface && styles.viewportWeb,
            floatingChildren.length > 0 && styles.reserveFloating,
            footerChildren.length === 0 && !isWebSurface && styles.safeBottom,
          )}
          data-layout-viewport="true"
          style={{ position: props.__hasAbsoluteChildren ? 'relative' : undefined }}
        >
          {groupedBodyChildren.map((row) => (
            <Box
              key={row.sticky ? 'sticky' : row.row}
              data-layout-pin={row.sticky ? 'sticky' : undefined}
              className={cx(
                styles.viewportRow,
                row.sticky && styles.sticky,
                runtime.staticRender && !row.sticky && !props.__hasAbsoluteChildren && styles.viewportRowContained,
              )}
            >
              {row.children}
            </Box>
          ))}
        </Box>

        {floatingChildren.length > 0 && (
          <Box ref={floatingRef} className={styles.floating} data-layout-pin="floating">
            {floatingChildren}
          </Box>
        )}
      </Box>
      {footerChildren.length > 0 ? (
        <Box className={cx(styles.footer, isWebSurface ? styles.footerWeb : styles.safeBottom)}>{footerChildren}</Box>
      ) : null}
    </Box>
  );
}
