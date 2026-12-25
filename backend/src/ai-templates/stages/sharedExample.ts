import type { DesignerOutput } from '../orchestrator/pipeline.types';

type Example = NonNullable<DesignerOutput['sharedExample']>;

export function parseSharedExample(value: unknown, ids: Set<string>): Example | undefined {
  if (!value || typeof value !== 'object') {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const pageIds = Array.isArray(raw.pageIds) ? [...new Set<unknown>(raw.pageIds)] : [];
  if (!pageIds.length) {
    return undefined;
  }
  const text = (key: string) => (typeof raw[key] === 'string' ? raw[key].trim() : '');
  if (
    !text('name') ||
    pageIds.length < 2 ||
    !pageIds.every((id): id is string => typeof id === 'string' && ids.has(id))
  ) {
    throw new Error('sharedExample 需要简短名称及至少两个有效页面 id，无跨页示例时传空 pageIds');
  }
  return {
    name: text('name'),
    pageIds,
    time: text('time'),
    location: text('location'),
    option: text('option'),
    price: text('price'),
  };
}

export function exampleInstructions(
  brief: Pick<DesignerOutput, 'sharedExample'>,
  pageId?: string,
): string[] {
  const example = brief.sharedExample;
  if (!example || (pageId && !example.pageIds.includes(pageId))) {
    return [];
  }
  return [
    '共用业务示例：' + JSON.stringify(example),
    'pageIds 内每页的首个主卡片、详情或订单须展示同一对象。在内容区的 text、title 或 label 中原样写出 name，不能只放在图片或导航中。',
    '主对象的日期、地点、规格、单价若出现必须按示例原文显示，不可换成别的对象。默认数量 1，不虚构额外折扣，合计与单价和数量相符。其他推荐项可以不同。',
  ];
}

// Check visible content, never image descriptions, internal IDs or prompts.
export function exampleIssue(
  brief: Pick<DesignerOutput, 'sharedExample'>,
  pageId: string,
  nodes: readonly { alias?: string; props?: Record<string, unknown> }[],
): string | undefined {
  const example = brief.sharedExample;
  if (!example?.pageIds.includes(pageId)) {
    return;
  }
  const fields = nodes.flatMap(({ alias, props }) => {
    if (!props || ['core.screen', 'core.navbar', 'core.image'].includes(alias ?? '')) {
      return [];
    }
    return [props.text, props.title, props.label, props.description, props.value].filter(
      (value): value is string => typeof value === 'string',
    );
  });
  const normalize = (value: string) => value.normalize('NFKC').replace(/\s+/g, '');
  const content = fields.map(normalize).join('\n');
  if (!content.includes(normalize(example.name))) {
    return `请在正文显示主对象原名「${example.name}」，并保持跨页一致`;
  }
  // Compare whole amounts, so ¥68 cannot match ¥680. Other cards may have their own price.
  const amounts = (value: string) =>
    Array.from(value.matchAll(/¥(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)元/g), (match) =>
      Number(match.at(1) ?? match.at(2)),
    );
  const price = amounts(normalize(example.price)).at(0);
  const prices = amounts(content);
  if (price !== undefined && prices.length && !prices.includes(price)) {
    return `请显示「${example.name}」的单价 ${example.price}，并核对合计`;
  }
  // A date and a time can be rendered separately, and some pages only show one.
  const time = normalize(example.time);
  for (const pattern of [/\d{1,2}月\d{1,2}日/g, /\d{1,2}:\d{2}/g]) {
    const parts = (value: string) =>
      value
        .replace(/\d{1,2}:\d{2}:\d{2}/g, '')
        .match(pattern)
        ?.map((part) => part.replace(/\d+/g, (n) => String(Number(n)))) ?? [];
    const [expected] = parts(time);
    const shown = parts(content);
    if (expected && shown.length && !shown.includes(expected)) {
      return `请统一「${example.name}」的时间为 ${example.time}`;
    }
  }
}
