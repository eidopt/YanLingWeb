import type { ThemeLayoutDocument } from '../agent/types';
import { type CanvasViewIndex, indexPage, type SemanticEntry } from './nodeSemantics';

type Side = 'left' | 'right' | 'top' | 'bottom';
export interface PositionQuery {
  role?: string;
  region?: string;
  row?: number;
  column?: number;
  side?: Side;
  anchorId?: string;
  visibleOnly?: boolean;
}
export function filterPosition(entries: SemanticEntry[], query: PositionQuery) {
  const { role, region, row, column, side, anchorId, visibleOnly } = query;
  let matches = entries.filter(
    (e) =>
      (!role || e.role === role) &&
      (!region || e.region === region) &&
      (!row || e.row === row) &&
      (!column || e.column === column) &&
      (!visibleOnly || e.bounds?.visible),
  );
  if (!side) {
    return matches;
  }
  const horizontal = side === 'left' || side === 'right';
  const forward = side === 'right' || side === 'bottom';
  const anchor = anchorId ? entries.find((e) => e.node.id === anchorId)?.bounds : undefined;
  if (anchorId && !anchor) {
    return [];
  }
  if (anchor) {
    const distances = matches.flatMap((e) => {
      const b = e.bounds;
      if (!b || !b.visible || e.node.id === anchorId) {
        return [];
      }
      const overlap = horizontal
        ? Math.min(anchor.y + anchor.height, b.y + b.height) - Math.max(anchor.y, b.y)
        : Math.min(anchor.x + anchor.width, b.x + b.width) - Math.max(anchor.x, b.x);
      const gap = horizontal
        ? forward
          ? b.x - anchor.x - anchor.width
          : anchor.x - b.x - b.width
        : forward
          ? b.y - anchor.y - anchor.height
          : anchor.y - b.y - b.height;
      return overlap > 0 && gap >= -1 ? [{ e, gap }] : [];
    });
    const nearest = Math.min(...distances.map((x) => x.gap));
    return distances.filter((x) => x.gap <= nearest + 2).map((x) => x.e);
  }
  const measured = matches.filter((e) => e.bounds?.visible);
  if (measured.length) {
    matches = measured;
  }
  const rank = (e: SemanticEntry) =>
    measured.length && e.bounds
      ? horizontal
        ? e.bounds.x + e.bounds.width / 2
        : e.bounds.y + e.bounds.height / 2
      : horizontal
        ? e.column
        : e.row;
  const values = matches.map(rank).filter((v): v is number => v != null);
  if (!values.length) {
    return [];
  }
  const edge = forward ? Math.max(...values) : Math.min(...values);
  return matches.filter((e) => Math.abs((rank(e) ?? Infinity) - edge) <= (measured.length ? 3 : 0));
}

const ordinal = (v: string) => Number(v) || '零一二三四五六七八九十'.indexOf(v);
const roleTerms: [RegExp, string][] = [
  [/底部导航|底栏导航|底部菜单|底部标签栏/, 'page_footer_nav'],
  [/价格|售价|价钱|金额/, 'product_price'],
  [/商品名|商品标题/, 'product_name'],
  [/商品图/, 'product_image'],
  [/商品卡/, 'product_card'],
  [/主按钮|主要按钮/, 'primary_cta'],
  [/搜索框/, 'search_box'],
  [/头像/, 'avatar'],
  [/按钮/, 'button'],
  [/图片|配图/, 'image'],
  [/文字|文案/, 'text'],
];
export function spatialCandidates(document: ThemeLayoutDocument, prompt: string, view?: CanvasViewIndex) {
  if (/全部|所有|每个|批量|一起|都改|同时|分别|以及/.test(prompt)) {
    return;
  }
  // Ignore replacement copy when identifying the existing target.
  prompt = prompt.split(/改成|换成|替换为|改为|设置为/)[0];
  const relative =
    /(商品图|图片|配图|头像|搜索框|按钮)(?:的)?(右边|右侧|左边|左侧|下方|下面|上方|上面)(?:的)?(.+)/.exec(prompt);
  const role = roleTerms.find(([re]) => re.test(relative?.[3] ?? prompt))?.[1];
  if (!role) {
    return;
  }
  const row = /第\s*([一二三四五六七八九十]|\d+)\s*[排行]/.exec(prompt)?.[1];
  const col = /第\s*([一二三四五六七八九十]|\d+)\s*列/.exec(prompt)?.[1];
  const nth = /第\s*([一二三四五六七八九十]|\d+)\s*(?:个|张|件|款)/.exec(prompt)?.[1];
  const side: Side | undefined = relative?.[2].startsWith('下')
    ? 'bottom'
    : relative?.[2].startsWith('上')
      ? 'top'
      : /右边|右侧|最右/.test(prompt)
        ? 'right'
        : /左边|左侧|最左/.test(prompt)
          ? 'left'
          : /最上|顶部的/.test(prompt)
            ? 'top'
            : /最下|底部的/.test(prompt)
              ? 'bottom'
              : undefined;
  if (
    !side &&
    !row &&
    !col &&
    !nth &&
    ![
      'page_footer_nav',
      'primary_cta',
      'product_price',
      'product_name',
      'product_card',
      'product_image',
      'search_box',
    ].includes(role)
  ) {
    return;
  }
  const page =
    document.pages.find((p) => p.name && prompt.includes(p.name)) ??
    (prompt.includes('首页') ? document.pages[0] : undefined);
  if (page && page.id !== document.defaultPageId) {
    return;
  }
  const entries = indexPage(document.layout, document.defaultPageId, view);
  const group = entries.filter((e) => e.role === role || e.node.alias === 'core.' + role);
  if (!group.length) {
    return;
  }
  if (relative && side) {
    const anchorRole = roleTerms.find(([re]) => re.test(relative[1]))?.[1];
    let anchors = entries.filter(
      (e) => e.bounds?.visible && (e.role === anchorRole || e.node.alias === 'core.' + anchorRole),
    );
    if (nth) {
      anchors = anchors.slice(ordinal(nth) - 1, ordinal(nth));
    }
    const matches =
      anchors.length === 1 ? filterPosition([...group, anchors[0]], { side, anchorId: anchors[0].node.id }) : [];
    return { matches, group };
  }
  const namedItems = new Set(
    entries
      .filter((e) => e.role === 'product_name' && e.itemKey && e.label.length >= 2 && prompt.includes(e.label))
      .map((e) => e.itemKey),
  );
  const named = group.filter(
    (e) => (!!e.itemKey && namedItems.has(e.itemKey)) || (e.label.length >= 2 && prompt.includes(e.label)),
  );
  if (named.length === 1 && !named[0].bounds && role === 'button') {
    return;
  }
  let matches = filterPosition(named.length ? named : group, {
    side,
    row: row ? ordinal(row) : undefined,
    column: col ? ordinal(col) : undefined,
  });
  if (nth) {
    const index = ordinal(nth) - 1;
    if (matches.some((e) => e.itemIndex != null) && !row && !col) {
      matches = matches.filter((e) => e.itemIndex === index);
    } else {
      matches = matches[index] ? [matches[index]] : [];
    }
  }
  return { matches, group };
}
