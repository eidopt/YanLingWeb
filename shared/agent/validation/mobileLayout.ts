import { normalizeRpxUnits, normalizeStyleRecordUnits } from '../../theme-layout/lengthUnits';
import { MOBILE, mobileLayoutPatch } from '../../theme-layout/mobileLayout';
import type { ThemeLayoutDocument, ThemeLayoutNode, ValidationIssue } from '../types';
import { isPlainObject, issue } from './themeLayoutValidator.shared';

function px(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value !== 'string') {
    return undefined;
  }
  const size = normalizeRpxUnits(value.trim());
  return /^-?\d+(?:\.\d+)?(?:px)?$/.test(size) ? Number.parseFloat(size) : undefined;
}

function mobile(root: ThemeLayoutNode) {
  return (
    root.props?.surface !== 'web' &&
    root.props?.chrome !== 'none' &&
    (root.props?.surface === 'mini-program' ||
      root.props?.surface === 'mobile-app' ||
      root.props?.chrome === 'wechat' ||
      root.props?.chrome === 'app')
  );
}

const sizes: Record<string, number> = {
  caption: MOBILE.caption,
  eyebrow: MOBILE.caption,
  overline: MOBILE.caption,
  title: MOBILE.heading,
  heading: MOBILE.heading,
  display: MOBILE.display,
  price: MOBILE.heading,
  subheading: 16,
  subtitle: 16,
};

const vertical = new Set(['core.grid', 'core.stack', 'core.panel']);
const containers = new Set([...vertical, 'core.row']);

function titleKey(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, '') : '';
}

function isHeading(node: ThemeLayoutNode) {
  return node.alias === 'core.text' && ['title', 'heading', 'display'].includes(String(node.props?.variant));
}

function cleanMobileTitles(root: ThemeLayoutNode, node: ThemeLayoutNode) {
  const children = node.children;
  if (!children?.length) {
    return;
  }
  let title = titleKey(node.props?.title);
  if (node === root) {
    // The device chrome already renders the page title. Preserve navigation with real content.
    const first = children[0];
    if (
      first.alias === 'core.navbar' &&
      !first.children?.length &&
      !first.interactions &&
      !first.props?.subtitle &&
      !first.props?.leftArrow &&
      !first.props?.actionLabel &&
      first.slot !== 'footer' &&
      first.layout.mode !== 'absolute'
    ) {
      if (!title && first.props?.title) {
        (root.props ??= {}).title = first.props.title;
        title = titleKey(first.props.title);
      }
      children.shift();
    }
    const heading = children[0];
    if (
      children.length > 1 &&
      isHeading(heading) &&
      !heading.interactions &&
      title &&
      titleKey(heading.props?.text) === title
    ) {
      children.shift();
    }
  }
  if (node.alias === 'core.list-item' && node.props) {
    const texts = new Set(
      children.filter((child) => child.alias === 'core.text').map((child) => titleKey(child.props?.text)),
    );
    for (const key of ['title', 'description', 'note']) {
      const label = titleKey(node.props[key]);
      if (label && texts.has(label)) {
        delete node.props[key];
      }
    }
  }
  if (node.alias === 'core.panel' && title && node.props) {
    const repeated = children.some(
      (child) =>
        (child.alias === 'core.text' && titleKey(child.props?.text) === title) ||
        (child.alias === 'core.tag' && titleKey(child.props?.label) === title),
    );
    if (repeated || (root.children?.[0] === node && title === titleKey(root.props?.title))) {
      delete node.props.title;
    }
  }
}

// Page filling and later patches may add a second fixed action row after skeleton validation.
function normalizeMobileFooter(root: ThemeLayoutNode) {
  const footers = root.children?.filter((node) => node.slot === 'footer') ?? [];
  const navigation = footers.find((node) => node.alias === 'core.tabs' || node.alias === 'core.tabbar');
  for (const node of footers) {
    if (node !== (navigation ?? footers.at(-1))) {
      node.slot = 'body';
    }
    if (node.layout.pin === 'sticky' || node.layout.pin === 'floating') {
      delete node.layout.pin;
    }
  }
}

function fitMobileActions(node: ThemeLayoutNode, inGrid: boolean) {
  const listItem = node.alias === 'core.list-item';
  if ((!listItem && node.alias !== 'core.row') || node.layout.scroll === 'x' || node.layout.mode === 'absolute') {
    return;
  }
  const children = (node.children ?? []).filter((child) => child.layout.mode !== 'absolute');
  const buttons = children.filter((child) => child.alias === 'core.button');
  if (!buttons.length || children.length < 2) {
    return;
  }
  const prices = children.filter(
    (child) =>
      child.alias === 'core.text' &&
      (child.props?.variant === 'price' || /^[¥￥]\s*\d/.test(titleKey(child.props?.text))),
  );
  if (!prices.length && !inGrid && buttons.length < 2) {
    return;
  }
  if (listItem) {
    // ListItem renders its children in an unstyled content box, outside the parent's flex row.
    for (const child of [...prices, ...buttons]) {
      const props = (child.props ??= {});
      const style = isPlainObject(props.style) ? props.style : {};
      props.style = {
        ...style,
        display: child.alias === 'core.button' ? 'flex' : 'block',
        width: '100%',
        maxWidth: '100%',
        marginTop: '8px',
      };
    }
    return;
  }
  const props = (node.props ??= {});
  const style = isPlainObject(props.style) ? props.style : {};
  if (inGrid && prices.length) {
    Object.assign(style, { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start' });
  } else {
    style.flexWrap = 'wrap';
  }
  props.style = style;
  for (const child of [...buttons, ...prices]) {
    const childProps = (child.props ??= {});
    const childStyle = isPlainObject(childProps.style) ? childProps.style : {};
    childProps.style = {
      ...childStyle,
      maxWidth: '100%',
      flex: '0 0 auto',
      ...(child.alias === 'core.button' ? { whiteSpace: 'normal', overflowWrap: 'anywhere' } : {}),
    };
  }
}

/** Only for generated documents. Never rewrite user drafts or imported templates. */
export function applyMobileDefaults(document: ThemeLayoutDocument): void {
  for (const page of document.pages) {
    const root = page.layout;
    function visit(node: ThemeLayoutNode, parent?: ThemeLayoutNode, inGrid = false) {
      cleanMobileTitles(root, node);
      applyMobileNodeDefaults(root, node, parent);
      const narrow = inGrid || (node.alias === 'core.grid' && Number(node.props?.columns ?? 2) > 1);
      node.children?.forEach((child) => visit(child, node, narrow));
      fitMobileActions(node, narrow);
    }
    if (mobile(root)) {
      visit(root);
      normalizeMobileFooter(root);
    }
  }
  const current = document.pages.find((page) => page.id === document.defaultPageId);
  if (current) {
    document.layout = current.layout;
  }
}

export function applyMobileNodeDefaults(root: ThemeLayoutNode, node: ThemeLayoutNode, parent?: ThemeLayoutNode) {
  if (!mobile(root) || !(node as Partial<ThemeLayoutNode>).layout) {
    return;
  }
  const props = (node.props ??= {});
  const style = isPlainObject(props.style) ? normalizeStyleRecordUnits(props.style) : {};
  if (node.alias === 'core.text') {
    const size = px(style.fontSize);
    if (size !== undefined) {
      style.fontSize = Math.max(size, MOBILE.caption) + 'px';
    }
    style.fontSize ??=
      (typeof props.variant === 'string' && Object.prototype.hasOwnProperty.call(sizes, props.variant)
        ? sizes[props.variant]
        : MOBILE.body) + 'px';
    style.lineHeight ??= props.variant === 'display' ? 1.2 : MOBILE.lineHeight;
  }
  if (node.alias === 'core.button' && !['pill', 'link'].includes(String(props.variant))) {
    const height = px(style.minHeight ?? node.layout.minHeight);
    if (
      (style.minHeight == null && node.layout.minHeight == null) ||
      (height !== undefined && height < MOBILE.target)
    ) {
      style.minHeight = MOBILE.target + 'px';
    }
  }
  if (node.alias === 'core.panel') {
    style.borderRadius ??= MOBILE.radius + 'px';
    if (!Object.keys(style).some((k) => k.startsWith('padding'))) {
      style.padding = MOBILE.inset + 'px';
    }
  }
  if (containers.has(node.alias)) {
    const gap = px(style.gap ?? props.gap);
    if (gap !== undefined) {
      const nearest = MOBILE.spacing.reduce<number>((a, b) => (Math.abs(b - gap) < Math.abs(a - gap) ? b : a), 0);
      if (style.gap != null) {
        style.gap = nearest + 'px';
      } else {
        props.gap = nearest + 'px';
      }
    }
    if (
      node.layout.scroll === 'y' &&
      !node.layout.height &&
      !node.layout.maxHeight &&
      !style.height &&
      !style.maxHeight
    ) {
      node.layout.maxHeight = MOBILE.scrollHeight + 'px';
    }
  }
  if (
    parent === root &&
    node.layout.mode !== 'absolute' &&
    node.layout.pin !== 'floating' &&
    node.layout.flowRow == null &&
    !style.width &&
    !node.layout.width
  ) {
    node.layout.width = '100%';
  }
  if (node.layout.pin === 'floating') {
    style.minHeight ??= MOBILE.target + 'px';
  }
  if (node.alias === 'core.tabbar' && parent === root) {
    node.slot = 'footer';
  }
  if (node.alias === 'core.row' && node.layout.scroll === 'x') {
    props.wrap = false;
  }
  if (Object.keys(style).length) {
    props.style = style;
  }
}

/** Structural errors always apply. Geometry budgets only apply to new phone-sized output. */
export function mobileLayoutIssues(root: ThemeLayoutNode, path: string, generated: boolean): ValidationIssue[] {
  const errors: ValidationIssue[] = [];
  const checkSizes = generated && mobile(root);
  const pins = new Set<string>();
  function walk(node: ThemeLayoutNode, at: string, parent: ThemeLayoutNode | undefined, available: number) {
    const layout = (node as Partial<ThemeLayoutNode>).layout;
    if (!layout) {
      return;
    }
    const props = node.props ?? {};
    const style = isPlainObject(props.style) ? props.style : {};
    const fail = (key: string, message: string) =>
      errors.push(issue('error', at, 'mobile_' + key, node.id + '：' + message));
    const { pin, scroll } = mobileLayoutPatch({ ...layout });
    if (pin !== layout.pin || scroll !== layout.scroll) {
      fail('layout', 'pin 或 scroll 枚举无效');
    }
    if (pin && pin !== 'none') {
      if (parent !== root || node.slot === 'footer' || node.alias === 'core.tabbar' || layout.mode === 'absolute') {
        fail('pin', '吸顶和悬浮只支持 screen 的非底栏流式直接子节点');
      }
      if (pins.has(pin)) {
        fail('duplicate_pin', '每页只允许一个 ' + pin + '，其余改为 none');
      }
      pins.add(pin);
    }
    if ((scroll === 'x' && node.alias !== 'core.row') || (scroll === 'y' && !vertical.has(node.alias))) {
      fail('scroll', '横滑使用 row，竖滚使用 stack、panel 或 grid');
    }
    const width = style.width ?? layout.width;
    const fixed = typeof width === 'number' && style.width == null ? undefined : px(width);
    const gap = px(style.gap ?? props.gap) ?? MOBILE.gap;
    const paddingFields = (typeof style.padding === 'string' ? style.padding : String(px(style.padding) ?? 0))
      .trim()
      .split(/\s+/);
    const padding = px(paddingFields[1] ?? paddingFields[0]) ?? 0;
    let inner = Math.max(
      0,
      (fixed ?? available) -
        (px(style.paddingLeft ?? paddingFields[3]) ?? padding) -
        (px(style.paddingRight) ?? padding),
    );
    const children = Array.isArray(node.children) ? node.children : [];
    if (checkSizes) {
      if (node.slot === 'footer' && parent !== root) {
        fail('footer', 'footer 只支持 screen 直接子节点，请改为 body');
      }
      if (scroll === 'x' && (style.flexWrap === 'wrap' || style.overflowX === 'hidden')) {
        fail('scroll_conflict', '横滑区域不能换行或隐藏横向溢出');
      }
      if (
        node.alias === 'core.button' &&
        !['pill', 'link'].includes(String(props.variant)) &&
        (px(style.minHeight ?? layout.minHeight) ?? MOBILE.target) < MOBILE.target
      ) {
        fail('target', '主操作高度至少 44px');
      }
      if (style.position === 'fixed' || width === '100vw') {
        fail('viewport', '使用布局容器宽度或 pin，禁止定位到浏览器窗口');
      }
      if (
        node !== root &&
        layout.mode !== 'absolute' &&
        parent?.layout.scroll !== 'x' &&
        (fixed ?? 0) > available &&
        style.maxWidth !== '100%'
      ) {
        fail('width', '固定宽度超过可用 ' + available + 'px，改为 100% 或缩小');
      }
      if (node.alias === 'core.text' && (px(style.fontSize) ?? MOBILE.body) < MOBILE.caption) {
        fail('font', '辅助文字最小 12px');
      }
      if (node.alias === 'core.row' && scroll !== 'x' && props.wrap !== true && style.flexWrap !== 'wrap') {
        const flow = children.filter((c) => (c as Partial<ThemeLayoutNode>).layout && c.layout.mode !== 'absolute');
        const required = flow.reduce(
          (sum, c) => {
            const s = isPlainObject(c.props?.style) ? c.props.style : {};
            const w = s.width ?? c.layout.width;
            const min = px(s.minWidth ?? c.layout.minWidth) ?? 0;
            const basis =
              typeof w === 'string' && /^\d+(\.\d+)?%$/.test(w)
                ? w === '100%'
                  ? 0
                  : (inner * parseFloat(w)) / 100
                : (px(s.width ?? (typeof w === 'string' ? w : undefined)) ?? 0);
            return sum + Math.max(min, basis);
          },
          Math.max(0, flow.length - 1) * gap,
        );
        if (required > inner + 1) {
          fail('row', '同行宽度和间距超过 ' + inner + 'px，请用弹性列、wrap 或 scroll=x');
        }
      }
    }
    if (node === root) {
      inner = MOBILE.viewport - MOBILE.inset * 2;
    }
    if (node.alias === 'core.grid' && !style.gridTemplateColumns) {
      const columns = Math.max(1, Number(props.columns) || 2);
      inner = (inner - gap * (columns - 1)) / columns;
    }
    children.forEach((child, i) => walk(child, at + '.children[' + i + ']', node, inner));
  }
  walk(root, path, undefined, MOBILE.viewport);
  return errors;
}

/** Report only new errors so an unrelated AI edit can still update a legacy page. */
export function newMobileLayoutIssues(before: ThemeLayoutNode | undefined, after: ThemeLayoutNode) {
  const next = mobileLayoutIssues(after, after.id, true);
  if (!before || !next.length) {
    return next;
  }
  const previous = mobileLayoutIssues(before, before.id, true);
  return next.filter((item) => !previous.some((old) => old.code === item.code && old.message === item.message));
}
