import type { ThemeLayoutNode, ThemeLayoutNodeSemanticMeta } from '../agent/types';

export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
}
export interface CanvasViewIndex {
  pageId: string;
  rootId: string;
  nodes: { id: string; alias: string; bounds: ViewBox }[];
}
export interface SemanticEntry {
  node: ThemeLayoutNode;
  parentId?: string;
  role: string;
  label: string;
  region: string;
  slotKey: string;
  row?: number;
  column?: number;
  itemIndex?: number;
  itemKey?: string;
  bounds?: ViewBox;
}

const roles: Record<string, string> = {
  'core.screen': 'page_header',
  'core.navbar': 'page_header',
  'core.tabbar': 'page_footer_nav',
  'core.search': 'search_box',
  'core.image': 'image',
  'core.input': 'form_field',
  'core.avatar': 'avatar',
  'core.grid': 'grid',
  'core.list': 'list',
  'core.form': 'form',
  'core.carousel': 'banner',
};
function label(node: ThemeLayoutNode) {
  const p = node.props ?? {};
  const value = [p.text, p.label, p.title, p.alt, p.placeholder, p.active, node.meta?.displayName].find(
    (v) => typeof v === 'string' && v.trim(),
  );
  return typeof value === 'string' ? value.slice(0, 80) : node.alias.replace(/^core\./, '');
}
function inferRole(node: ThemeLayoutNode) {
  const p = node.props ?? {};
  if (node.slot === 'footer' && ['core.tabs', 'svc-bottom-bar', 'com-bottom-tabs'].includes(node.alias)) {
    return 'page_footer_nav';
  }
  if (node.alias === 'core.button') {
    return p.variant === 'primary' || p.variant == null ? 'primary_cta' : 'secondary_action';
  }
  if (node.alias === 'core.text') {
    if (p.variant === 'price' || /^[¥￥$]\s*\d/.test(label(node))) {
      return 'product_price';
    }
    if (['heading', 'display', 'title', 'subheading'].includes(String(p.variant))) {
      return 'section_header';
    }
  }
  return roles[node.alias] ?? node.alias.replace(/^core\./, '');
}

function validBox(b: ViewBox | undefined): b is ViewBox {
  return (
    !!b &&
    typeof b.visible === 'boolean' &&
    [b.x, b.y, b.width, b.height].every((n) => Number.isFinite(n) && Math.abs(n) < 1e6) &&
    b.width > 0 &&
    b.height > 0
  );
}

// The document owns identity. Measurements only decorate matching, current-page nodes.
export function indexPage(root: ThemeLayoutNode, pageId: string, view?: CanvasViewIndex): SemanticEntry[] {
  const boxes = new Map<string, CanvasViewIndex['nodes'][number]>();
  if (view?.pageId === pageId && view.rootId === root.id && Array.isArray(view.nodes)) {
    for (const item of view.nodes.slice(0, 2000) as (CanvasViewIndex['nodes'][number] | null)[]) {
      if (typeof item?.id === 'string' && validBox(item.bounds)) {
        const { x, y, width, height, visible } = item.bounds;
        boxes.set(item.id, { id: item.id, alias: item.alias, bounds: { x, y, width, height, visible } });
      }
    }
  }
  const entries: SemanticEntry[] = [];
  type Placement = Pick<SemanticEntry, 'row' | 'column' | 'itemIndex' | 'itemKey'>;
  function visit(node: ThemeLayoutNode, parent: ThemeLayoutNode | undefined, region: string, placement: Placement) {
    const item = boxes.get(node.id);
    const meta = node.meta;
    const entry: SemanticEntry = {
      node,
      parentId: parent?.id,
      label: label(node),
      role: meta?.aiRole ?? inferRole(node),
      region: meta?.regionKey ?? region,
      slotKey: meta?.slotKey ?? pageId + '.' + node.id + '.' + node.alias.replace(/^core\./, ''),
      ...placement,
      ...(item?.alias === node.alias ? { bounds: item.bounds } : {}),
    };
    entries.push(entry);
    const columns = node.alias === 'core.grid' ? Math.max(1, Math.floor(Number(node.props?.columns) || 2)) : 0;
    const ordered = [...(node.children ?? [])].sort((a, b) => (a.layout.order ?? 0) - (b.layout.order ?? 0));
    ordered.forEach((child, i) => {
      const next = columns
        ? { row: Math.floor(i / columns) + 1, column: (i % columns) + 1, itemIndex: i, itemKey: child.id }
        : placement;
      visit(child, node, node === root ? pageId + '.' + child.id : entry.region, next);
    });
  }
  visit(root, undefined, pageId, {});
  // Identify a repeated product by its own subtree, never by heading size.
  const products = new Set(entries.filter((e) => e.itemKey && e.role === 'product_price').map((e) => e.itemKey));
  const names = new Set<string>();
  for (const e of entries) {
    if (!e.itemKey || !products.has(e.itemKey) || e.node.meta?.aiRole) {
      continue;
    }
    if (e.itemKey === e.node.id) {
      e.role = 'product_card';
    } else if (e.role === 'image') {
      e.role = 'product_image';
    } else if ((e.role === 'section_header' || e.role === 'text') && !names.has(e.itemKey)) {
      e.role = 'product_name';
      names.add(e.itemKey);
    }
  }
  return entries;
}

export function annotatePage(root: ThemeLayoutNode, pageId: string) {
  for (const e of indexPage(root, pageId)) {
    const meta: ThemeLayoutNodeSemanticMeta = {
      ...e.node.meta,
      aiRole: e.role,
      regionKey: e.region,
      slotKey: e.slotKey,
      displayName: e.label,
    };
    if (e.itemKey) {
      meta.itemKey = e.itemKey;
      meta.itemIndex = e.itemIndex;
    } else {
      delete meta.itemIndex;
      delete meta.itemKey;
    }
    e.node.meta = meta;
  }
}

// A copy retains its role but belongs to a new slot and placement.
export function clearCopiedIdentity(node: ThemeLayoutNode) {
  if (!node.meta) {
    return;
  }
  delete node.meta.slotKey;
  delete node.meta.regionKey;
  delete node.meta.itemKey;
  delete node.meta.itemIndex;
}
