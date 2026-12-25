import type { ThemeComponentDescriptor, ThemeLayoutDocument } from '@shared/agent/contracts/agent';
import { CORE_COMPONENTS } from '@shared/agent/runtime';

import {
  buildStructuredEditorMessages,
  selectEditorTurnModel,
  selectTemplateGenerationModel,
} from './ai.service.helpers';

function makeDocument(): ThemeLayoutDocument {
  const root = {
    id: 'home-screen',
    alias: 'core.screen',
    layout: { mode: 'flow' as const },
    props: { title: '首页' },
    children: [
      {
        id: 'home-title',
        alias: 'core.text',
        layout: { mode: 'flow' as const },
        props: { text: '欢迎来到优选商城' },
      },
      {
        id: 'home-cta',
        alias: 'core.button',
        layout: { mode: 'flow' as const },
        props: { label: '立即购买', variant: 'primary' },
      },
    ],
  };

  const customComponent: ThemeComponentDescriptor = {
    alias: 'biz-promo-card',
    name: '促销卡片',
    kind: 'layout',
    description: 'custom promo card',
    props: [{ name: 'title', type: 'string', label: '标题' }],
  };

  return {
    version: 1,
    themeId: 'demo-shop',
    themeName: '优选商城',
    description: '演示电商模板',
    components: [...CORE_COMPONENTS, customComponent],
    defaultPageId: 'home',
    pages: [{ id: 'home', name: '首页', layout: root }],
    layout: root,
  };
}

describe('selectTemplateGenerationModel', () => {
  it.each([
    ['openaiCompatible', 'deepseek-v4-pro', 'deepseek-flash', 'deepseek-flash'],
    ['openaiCompatible', 'deepseek-v4-pro', undefined, 'deepseek-v4-flash'],
    ['openai', 'gpt-5.5', undefined, 'gpt-5.5'],
    ['openaiCompatible', 'custom', 'fast', 'fast'],
  ])('selects the template model for %s / %s / %s', (provider, pro, lite, expected) => {
    expect(selectTemplateGenerationModel({ provider, models: { pro, lite } })).toBe(expected);
  });
});

describe('selectEditorTurnModel', () => {
  it('routes simple bound single-node edits to liteModel', () => {
    expect(
      selectEditorTurnModel({
        requestedModel: 'model-pro',
        models: { pro: 'model-pro', lite: 'model-lite' },
        prompt: '把主按钮文案改成立即抢购',
        hasBoundTarget: true,
        hasClarificationChoice: false,
      }),
    ).toBe('model-lite');
  });

  it('keeps complex page/insertion/batch edits on proModel', () => {
    expect(
      selectEditorTurnModel({
        requestedModel: 'model-pro',
        models: { pro: 'model-pro', lite: 'model-lite' },
        prompt: '新建一个我的订单页面并同步底部导航',
        hasBoundTarget: true,
        hasClarificationChoice: false,
      }),
    ).toBe('model-pro');

    expect(
      selectEditorTurnModel({
        requestedModel: 'model-pro',
        models: { pro: 'model-pro', lite: 'model-lite' },
        prompt: '把标题改成新品上市',
        hasBoundTarget: false,
        hasClarificationChoice: false,
      }),
    ).toBe('model-pro');
  });

  it('falls back to pro when lite is not configured', () => {
    expect(
      selectEditorTurnModel({
        requestedModel: 'model-pro',
        models: { pro: 'model-pro' },
        prompt: '把主按钮改成下单',
        hasBoundTarget: true,
        hasClarificationChoice: false,
      }),
    ).toBe('model-pro');
  });
});

describe('buildStructuredEditorMessages deduplication & stable prefix', () => {
  it('excludes custom components from prefix and omits repeated context on follow-up', () => {
    const doc = makeDocument();
    const pages = [{ pageId: 'home', name: '首页', rootNodeId: 'home-screen', isActive: true }];
    const templateKnowledge = {
      effectiveProfile: {
        profileVersion: 1,
        templateVersion: 1,
        templateId: 'demo-shop',
        devices: ['mobile-app'],
        pages: [{ pageKey: 'home', pageId: 'home', pageKind: 'home', name: '首页' }],
        regions: [],
        slots: [
          {
            slotKey: 'home.cta',
            pageKey: 'home',
            nodeId: 'home-cta',
            component: 'core.button',
            editableProps: ['label'],
          },
        ],
        patterns: [],
      },
      assets: { hero: { url: '/a.png' } },
    };

    const turn1 = buildStructuredEditorMessages({
      req: { prompt: '修改首页按钮', document: doc, pages },
      prompt: '修改首页按钮',
      selectedChoiceText: '',
      providerLog: [],
      templateKnowledge,
      boundTargetText: 'Resolved target: id=home-cta',
    });

    const prefixJoined = turn1.prefixMessages
      .map((m) => (typeof m.content === 'string' ? m.content : ''))
      .join('\n');
    expect(prefixJoined).not.toContain('biz-promo-card');
    expect(prefixJoined).toContain('core.button');

    const turn1Raw = turn1.messages.at(-1)?.content;
    const turn1User = typeof turn1Raw === 'string' ? turn1Raw : '';
    expect(turn1User).toContain('Selected UI design skills:');
    expect(turn1User).toContain('Custom template components:');
    expect(turn1User).toContain('biz-promo-card');
    expect(turn1User).toContain('Template semantic config from database:');

    const turn2 = buildStructuredEditorMessages({
      req: { prompt: '再把标题改短一点', document: doc, pages },
      prompt: '再把标题改短一点',
      selectedChoiceText: '',
      providerLog: [
        { role: 'user', content: '修改首页按钮' },
        { role: 'assistant', content: '已修改' },
      ],
      templateKnowledge,
      boundTargetText: 'Resolved target: id=home-title',
    });

    expect(turn2.prefixMessages).toEqual(turn1.prefixMessages);
    const turn2Raw = turn2.messages.at(-1)?.content;
    const turn2User = typeof turn2Raw === 'string' ? turn2Raw : '';
    expect(turn2User).not.toContain('Selected UI design skills:');
    expect(turn2User).not.toContain('Custom template components:');
    expect(turn2User).not.toContain('Template semantic config from database:');
    expect(turn2User).toContain('Focused editable nodes:');
  });
});
