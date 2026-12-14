/** CSS pixels in the screen coordinate system. Existing documents opt into pin/scroll per node. */
export interface MobileLayout {
  pin?: 'none' | 'sticky' | 'floating';
  scroll?: 'none' | 'x' | 'y';
}

export function mobileLayoutPatch(input: Record<string, unknown>): MobileLayout {
  const result: MobileLayout = {};
  const { pin, scroll } = input;
  if (pin === 'sticky' || pin === 'floating' || pin === 'none') {
    result.pin = pin;
  }
  if (scroll === 'x' || scroll === 'y' || scroll === 'none') {
    result.scroll = scroll;
  }
  return result;
}

export const MOBILE = {
  viewport: 320,
  inset: 16,
  gap: 12,
  radius: 16,
  target: 44,
  caption: 12,
  body: 15,
  heading: 18,
  display: 26,
  lineHeight: 1.5,
  scrollHeight: 240,
  spacing: [0, 4, 8, 12, 16, 20, 24, 32],
} as const;

export const MOBILE_LAYOUT_SPEC = [
  '## 手机 APP 与小程序布局（网页不套用）',
  '优先匹配用户参考图的区域顺序、留白、字号层次、图片比例、密度和固定区域。没有参考图时按下列默认值。',
  `按375px设计，复核${MOBILE.viewport}/375/414px。screen自带左右${MOBILE.inset}px留白、顶部状态栏和底部安全区，勿重复添加。`,
  `间距使用 ${MOBILE.spacing.join('/')}px。区块间距${MOBILE.gap}px，卡片圆角${MOBILE.radius}px。避免每个区块都套卡片。`,
  `辅助文字≥${MOBILE.caption}px，正文${MOBILE.body}px，标题${MOBILE.heading}px，主数字${MOBILE.display}px，正文行高${MOBILE.lineHeight}。`,
  `主按钮高度≥${MOBILE.target}px。`,
  '尺寸写节点 layout.width/height/minWidth/maxHeight，百分比用字符串，固定尺寸用px字符串。行内文字列用100%弹性宽度，缩略图用固定宽度。',
  '优先级 props.style > 显式布局与组件属性 > 默认值。禁止重复冲突声明。不要用100vw或position:fixed。',
  'screen直接子节点 layout.pin="sticky" 表示吸顶筛选栏，"floating" 表示右下悬浮按钮，分别最多一个。底栏用slot="footer"。',
  '横滑用 core.row + layout.scroll="x"，子项显式给宽度。局部竖滚用 stack/panel/grid + layout.scroll="y" 并指定高度。',
  'pin/scroll 用 "none" 取消。避免绝对定位堆叠和超宽固定行。长文案允许换行，主操作必须可达。',
].join('\n');

/** AI edits patch individual style properties without losing existing local overrides. */
export function mergeNodeProps(previous: Record<string, unknown> | undefined, patch: Record<string, unknown>) {
  const props = { ...previous, ...patch };
  if (previous?.style && typeof previous.style === 'object' && patch.style && typeof patch.style === 'object') {
    props.style = { ...previous.style, ...patch.style };
  }
  return props;
}
