import { nextRootFlowRow } from './layoutOperations';
import { createNodeId, flattenNodes } from './nodeOperations';
import { FOOTER_ALIASES } from './types';
import { clearCopiedIdentity } from '@shared/theme-layout/nodeSemantics';
import { getThemeLayoutPage, type ThemeLayoutDocument, type ThemeLayoutNode } from 'ui/layout/types';

export interface LibraryItem {
  key: string;
  pageId: string;
  node: ThemeLayoutNode;
}

// A type can appear many times with different content, styles and actions.
export function collectLibraryItems(document: ThemeLayoutDocument): LibraryItem[] {
  return document.pages.flatMap((page) =>
    flattenNodes(page.layout)
      .filter(({ node }) => node.alias !== 'core.screen')
      .map(({ node }) => ({ key: JSON.stringify([page.id, node.id]), pageId: page.id, node })),
  );
}

// Only the outer node changes parent. Keep the internal layout of a group intact.
function detachNode(node: ThemeLayoutNode): ThemeLayoutNode {
  const layout = { ...node.layout, mode: 'flow' as const };
  delete layout.order;
  delete layout.flowRow;
  delete layout.gridColumn;
  delete layout.gridRow;
  delete layout.pin;
  layout.width ??= node.frame?.width;
  layout.height ??= node.frame?.height;
  return { ...node, layout, frame: undefined, slot: undefined };
}

export function createLibraryPreviewDocument(document: ThemeLayoutDocument, item: LibraryItem): ThemeLayoutDocument {
  const layout = detachNode(item.node);
  const page = getThemeLayoutPage(document, item.pageId);
  return { ...document, defaultPageId: page.id, pageName: page.name, pages: [{ ...page, layout }], layout };
}

export function instantiateLibraryItem(item: LibraryItem, root: ThemeLayoutNode, parentId: string) {
  const copy = detachNode(structuredClone(item.node));
  const nodes = flattenNodes(copy);
  const ids = new Map<string, string>();
  for (const { node } of nodes) {
    const id = createNodeId(node.alias);
    ids.set(node.id, id);
    node.id = id;
    clearCopiedIdentity(node);
  }
  for (const { node } of nodes) {
    const interactions = node.interactions;
    if (!interactions) {
      continue;
    }
    for (const action of [interactions.onClick, interactions.onActionClick, interactions.onStatusClick]) {
      if (action && 'targetNodeId' in action) {
        action.targetNodeId = ids.get(action.targetNodeId) ?? action.targetNodeId;
      }
    }
  }

  const atRoot = parentId === root.id;
  const footer = item.node.slot === 'footer' || FOOTER_ALIASES.has(copy.alias) || copy.alias === 'core.tabbar';
  copy.slot = atRoot && footer ? 'footer' : 'body';
  if (atRoot && !footer) {
    copy.layout.flowRow = nextRootFlowRow(root);
  }
  return copy;
}
