import type { ThemeLayoutDocument, ThemeLayoutNode } from '@shared/agent/contracts/agent';

import { bindEditorEditTarget, buildEditorClarification } from './editorClarification';

function textNode(id: string, text: string): ThemeLayoutNode {
  return {
    id,
    alias: 'core.text',
    layout: { mode: 'flow' },
    props: { text },
  };
}

function buttonNode(id: string, label: string): ThemeLayoutNode {
  return {
    id,
    alias: 'core.button',
    layout: { mode: 'flow' },
    props: { label, variant: 'primary' },
  };
}

function documentWith(children: ThemeLayoutNode[]): ThemeLayoutDocument {
  const layout: ThemeLayoutNode = {
    id: 'home-screen',
    alias: 'core.screen',
    layout: { mode: 'flow' },
    props: { title: '首页' },
    children,
  };
  return {
    version: 1,
    themeId: 'theme',
    themeName: 'theme',
    description: 'test',
    components: [],
    defaultPageId: 'home',
    pages: [{ id: 'home', name: '首页', layout }],
    layout,
  };
}

describe('editor target binding', () => {
  it('binds one high-scoring node and does not ask', () => {
    const document = documentWith([textNode('title-1', '欢迎'), textNode('price-1', '价格 128')]);
    const input = { prompt: '把价格改成 99', document };
    expect(buildEditorClarification(input)).toBeNull();
    expect(bindEditorEditTarget(input)).toMatchObject({
      nodeId: 'price-1',
      alias: 'core.text',
    });
  });

  it('asks when two nodes match about equally', () => {
    const document = documentWith([
      textNode('price-a', '价格 128'),
      textNode('price-b', '价格 256'),
    ]);
    const input = { prompt: '把价格改成 99', document };
    const clarification = buildEditorClarification(input);
    expect(clarification?.reason).toBe('node_target_unclear');
    expect(clarification?.options.map((option) => option.id).sort()).toEqual([
      'price-a',
      'price-b',
    ]);
    expect(bindEditorEditTarget(input)).toBeNull();
  });

  it('uses the selected node when the user has one selected', () => {
    const selected = textNode('title-1', '欢迎');
    const document = documentWith([selected, textNode('price-1', '价格 128')]);
    const input = { prompt: '改成红色', document, selectedNode: selected };
    expect(buildEditorClarification(input)).toBeNull();
    expect(bindEditorEditTarget(input)?.nodeId).toBe('title-1');
  });

  it('binds nodes from secondary pages in multi-page documents', () => {
    const document = documentWith([textNode('home-title', '首页')]);
    document.pages.push({
      id: 'orders',
      name: '订单页',
      layout: {
        id: 'orders-screen',
        alias: 'core.screen',
        layout: { mode: 'flow' },
        props: { title: '订单' },
        children: [textNode('orders-coupon', '优惠券 20 元')],
      },
    });
    const input = { prompt: '把优惠券改成 50 元', document };
    expect(buildEditorClarification(input)).toBeNull();
    expect(bindEditorEditTarget(input)).toMatchObject({
      nodeId: 'orders-coupon',
      alias: 'core.text',
    });
  });

  it('scores Chinese bigrams beyond the first two characters in long prompts', () => {
    const document = documentWith([
      textNode('hero-title', '春季新品'),
      buttonNode('cta-btn', '立即预约'),
      buttonNode('other-btn', '查看详情'),
    ]);
    const input = { prompt: '把底部的立即预约按钮改成免费试听', document };
    expect(buildEditorClarification(input)).toBeNull();
    expect(bindEditorEditTarget(input)).toMatchObject({
      nodeId: 'cta-btn',
      alias: 'core.button',
    });
  });

  it('does not let stale selectedNode hijack an explicit competing target', () => {
    const selected = textNode('hero-title', '春季新品');
    const document = documentWith([
      selected,
      buttonNode('cta-btn', '立即预约'),
      buttonNode('other-btn', '查看详情'),
    ]);
    const input = {
      prompt: '把底部的立即预约按钮改成免费试听',
      document,
      selectedNode: selected,
    };
    expect(buildEditorClarification(input)).toBeNull();
    expect(bindEditorEditTarget(input)).toMatchObject({
      nodeId: 'cta-btn',
      alias: 'core.button',
    });
  });

  it('asks clarification when stale selectedNode competes with ambiguous explicit targets', () => {
    const selected = textNode('hero-title', '春季新品');
    const document = documentWith([
      selected,
      buttonNode('reserve-a', '立即预约'),
      buttonNode('reserve-b', '立即预约体验'),
    ]);
    const input = {
      prompt: '把底部的立即预约按钮改成免费试听',
      document,
      selectedNode: selected,
    };
    const clarification = buildEditorClarification(input);
    expect(clarification?.reason).toBe('node_target_unclear');
    expect(clarification?.options.map((option) => option.id).sort()).toEqual([
      'reserve-a',
      'reserve-b',
    ]);
    expect(bindEditorEditTarget(input)).toBeNull();
  });

  it('keeps selectedNode when the prompt references the current selection deictically', () => {
    const selected = textNode('hero-title', '春季新品');
    const document = documentWith([selected, buttonNode('cta-btn', '立即预约')]);
    const input = {
      prompt: '把当前选中的这个标题改成春季上新',
      document,
      selectedNode: selected,
    };
    expect(buildEditorClarification(input)).toBeNull();
    expect(bindEditorEditTarget(input)?.nodeId).toBe('hero-title');
  });

  it('deduplicates document.layout and pages[0].layout when deserialized separately', () => {
    const baseDoc = documentWith([
      textNode('hero-title', '春季新品'),
      buttonNode('cta-btn', '立即预约'),
    ]);
    const document: ThemeLayoutDocument = {
      ...baseDoc,
      layout: JSON.parse(JSON.stringify(baseDoc.pages[0].layout)) as ThemeLayoutNode,
    };
    const input = { prompt: '把立即预约按钮改成限时尝鲜', document };
    expect(buildEditorClarification(input)).toBeNull();
    expect(bindEditorEditTarget(input)).toMatchObject({
      nodeId: 'cta-btn',
      alias: 'core.button',
    });
  });
});

it('clarifies duplicate prices and locks a confirmed target despite a stale selection', () => {
  const document = documentWith([textNode('left', '¥12'), textNode('right', '¥13')]);
  const input = { document, prompt: '把商品价格调大' };
  const clarification = buildEditorClarification(input);
  expect(clarification?.options.map((o) => o.id)).toEqual(['left', 'right']);
  expect(
    bindEditorEditTarget({ ...input, clarificationChoice: clarification?.options[1] }),
  ).toMatchObject({ nodeId: 'right', exact: true });
  const viewIndex = {
    pageId: document.defaultPageId,
    rootId: document.layout.id,
    nodes: ['left', 'right'].map((id, i) => ({
      id,
      alias: 'core.text',
      bounds: { x: i * 150, y: 40, width: 60, height: 30, visible: true },
    })),
  };
  expect(
    bindEditorEditTarget({
      ...input,
      prompt: '把右边的价格调大',
      viewIndex,
      selectedNode: document.layout.children?.[0],
    }),
  ).toMatchObject({ nodeId: 'right', exact: true });
});
