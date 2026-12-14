import type { ThemeLayoutDocument, ThemeLayoutNode } from '../types';

export interface EditorSemanticTargetLandmark {
  role: string;
  nodeId: string;
  alias: string;
  label: string;
}

import { indexPage } from '../../theme-layout/nodeSemantics';

function normalizeSemanticTarget(target: string): string {
  const normalized = target
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  const aliases: Record<string, string> = {
    bottom_nav: 'page_footer_nav',
    bottom_tabs: 'page_footer_nav',
    footer: 'page_footer_nav',
    footer_nav: 'page_footer_nav',
    footer_tabs: 'page_footer_nav',
    header: 'page_header',
    main: 'main_content',
    primary_button: 'primary_cta',
    search: 'search_box',
    selected: 'selected_node',
    title: 'page_title',
  };
  return aliases[normalized] ?? normalized;
}

export function listEditorSemanticTargetLandmarks(root: ThemeLayoutNode): EditorSemanticTargetLandmark[] {
  const entries = indexPage(root, root.id);
  const landmarks: EditorSemanticTargetLandmark[] = [];
  const add = (role: string, e: (typeof entries)[number]) =>
    landmarks.push({ role, nodeId: e.node.id, alias: e.node.alias, label: e.label });
  const header = entries.find((e) => e.node.alias === 'core.navbar' && e.node.props?.title) ?? entries[0];
  const titles = entries.filter((e) => e.role === 'page_title');
  if (!titles.length) {
    add('page_title', header);
  }
  add('page_header', header);
  add('main_content', entries[0]);
  for (const e of entries) {
    if (
      [
        'page_footer_nav',
        'primary_cta',
        'section_header',
        'search_box',
        'page_title',
        'product_price',
        'product_name',
        'product_image',
        'product_card',
        'secondary_action',
      ].includes(e.role)
    ) {
      add(e.role, e);
    }
  }
  return landmarks;
}

export function formatEditorSemanticTargetLandmarks(root: ThemeLayoutNode): string {
  const landmarks = listEditorSemanticTargetLandmarks(root);
  if (!landmarks.length) {
    return 'none detected';
  }
  return landmarks
    .map(
      (landmark) => `- ${landmark.role} -> nodeId=${landmark.nodeId}, alias=${landmark.alias}, label=${landmark.label}`,
    )
    .join('\n');
}

export function resolveEditorSemanticTarget(
  document: ThemeLayoutDocument,
  target: string,
  selectedNodeId?: string | null,
): { nodeId: string } | null {
  const role = normalizeSemanticTarget(target);

  const entries = indexPage(document.layout, document.defaultPageId);
  if (role === 'selected_node') {
    return selectedNodeId && entries.some((e) => e.node.id === selectedNodeId) ? { nodeId: selectedNodeId } : null;
  }
  const landmarks = listEditorSemanticTargetLandmarks(document.layout).filter((item) => item.role === role);
  const matches = landmarks.length
    ? landmarks
    : entries.filter((e) => e.role === role || e.slotKey === target).map((e) => ({ nodeId: e.node.id }));
  const landmark = matches.length === 1 ? matches[0] : matches.find((item) => item.nodeId === selectedNodeId);
  return landmark ? { nodeId: landmark.nodeId } : null;
}
