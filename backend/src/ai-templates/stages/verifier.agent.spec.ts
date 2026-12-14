import type { ThemeLayoutDocument } from '@shared/agent/contracts/agent';
import type {
  AIProvider,
  ProviderCapabilities,
  ProviderRequest,
  ProviderStreamEvent,
} from '@shared/agent/contracts/provider';
import { CORE_COMPONENTS } from '@shared/agent/runtime';

import type { AiTemplatePipelineProvider } from '../../ai/pipelineProvider.port';
import type {
  DesignerOutput,
  ExistingTemplateSummary,
  SchemaOutput,
} from '../orchestrator/pipeline.types';
import { VerifierAgent } from './verifier.agent';

const capabilities: ProviderCapabilities = {
  supportsStreaming: true,
  supportsToolCalls: true,
  supportsParallelToolCalls: false,
  supportsStructuredOutput: false,
  supportsReasoningEffort: false,
  supportsServerSideContext: false,
  reasoningMode: 'none',
  cacheStrategy: 'prefix',
  supportsDeveloperRole: false,
};

class FakeProvider implements AIProvider {
  readonly name = 'fake-provider';
  readonly requests: ProviderRequest[] = [];

  constructor(private readonly batches: ProviderStreamEvent[][]) {}

  getCapabilities(): ProviderCapabilities {
    return capabilities;
  }

  async *stream(request: ProviderRequest): AsyncIterable<ProviderStreamEvent> {
    this.requests.push(request);
    await Promise.resolve();
    const batch = this.batches.shift() ?? [];
    for (const event of batch) {
      yield event;
    }
  }

  cancel(): void {
    // No-op
  }
}

function makeBrief(): DesignerOutput {
  return {
    templateId: 'fresh-shop',
    name: '鲜果小站',
    tagline: '每日鲜果直达',
    archetype: 'fresh',
    variant: 'standard',
    heroMode: 'function-grid',
    platform: 'mini-program',
    chrome: 'wechat',
    scenario: '生鲜配送',
    audience: '社区家庭',
    pages: [{ id: 'home', name: '首页', kind: 'home', userTask: '浏览商品', primaryAction: '下单' }],
    cssVars: {
      '--accent': '#16A34A',
      '--surface': '#FFFFFF',
      '--surface-muted': '#F3F4F6',
      '--text-heading-color': '#111827',
      '--text-body-color': '#374151',
      '--text-muted-color': '#6B7280',
      '--panel-bg': '#FFFFFF',
      '--panel-border': '#E5E7EB',
      '--border-color': '#E5E7EB',
    },
    componentTemplatesDraft: [],
    bottomTabs: [{ targetPageId: 'home', label: '首页' }],
    category: 'commerce',
    displayCategory: 'commerce',
    whyArchetype: 'fit',
    whyHeroMode: 'fit',
    diversitySignature: 'fresh green grid',
  };
}

function makeValidSchema(validCssContract = true): SchemaOutput {
  const root = {
    id: 'home-screen',
    alias: 'core.screen',
    layout: { mode: 'flow' as const, width: '100%' },
    props: { title: '首页', surface: 'mini-program', chrome: 'wechat' },
    children: [
      {
        id: 'home-panel-1',
        alias: 'core.panel',
        layout: { mode: 'flow' as const },
        props: { tone: 'accent', gap: 10 },
        children: [
          {
            id: 'home-text-1',
            alias: 'core.text',
            layout: { mode: 'flow' as const },
            props: { text: '今日鲜果特惠', variant: 'heading' },
          },
          {
            id: 'home-btn-1',
            alias: 'core.button',
            layout: { mode: 'flow' as const },
            props: { label: '立即购买', variant: 'primary' },
          },
        ],
      },
    ],
  };

  const cssVars: Record<string, string> = validCssContract
    ? {
        '--accent': '#16A34A',
        '--surface': '#FFFFFF',
        '--surface-muted': '#F3F4F6',
        '--text-heading-color': '#111827',
        '--text-body-color': '#374151',
        '--text-muted-color': '#6B7280',
        '--panel-bg': '#FFFFFF',
        '--panel-border': '#E5E7EB',
        '--border-color': '#E5E7EB',
      }
    : { '--color-primary': '#16A34A' };

  const document: ThemeLayoutDocument = {
    version: 1,
    themeId: 'fresh-shop',
    themeName: '鲜果小站',
    description: '每日鲜果直达',
    components: [...CORE_COMPONENTS],
    defaultPageId: 'home',
    pages: [{ id: 'home', name: '首页', layout: root }],
    layout: root,
    componentTemplates: {},
    cssVars,
    style: { cssVars },
  };

  return { templateId: 'fresh-shop', document, rawToolInput: {} };
}

function makeExisting(): ExistingTemplateSummary[] {
  return [
    {
      templateId: 'old-shop',
      name: '旧店',
      archetype: 'editorial',
      heroMode: 'cover-story',
      displayCategory: 'commerce',
      diversitySignature: 'editorial story',
      componentTemplateAliases: [],
      primaryHue: '#EA580C',
      layoutSignature: 'screen(panel(image,text))',
    },
  ];
}

describe('VerifierAgent (merged single-call verifier)', () => {
  it('evaluates all 3 lenses in 1 LLM call and normalizes warning-only pass', async () => {
    const provider = new FakeProvider([
      [
        {
          type: 'tool_call',
          id: 'call-v',
          name: 'submit_verifier_verdicts',
          arguments: JSON.stringify({
            verdicts: [
              {
                lens: 'spec-compliance',
                pass: false,
                failures: [{ rule: 'polish', severity: 'warning', description: '可增加徽标' }],
                summary: '仅轻微建议',
              },
              { lens: 'diversity', pass: true, failures: [], summary: '差异化良好' },
              { lens: 'business-fidelity', pass: true, failures: [], summary: '业务贴合' },
            ],
          }),
        },
        { type: 'done', usage: { inputTokens: 300, outputTokens: 90, cacheHitTokens: 100 } },
      ],
    ]);

    const pipelineProvider: AiTemplatePipelineProvider = {
      getProviderForTemplatePipeline: () => ({
        provider,
        model: 'test-pro',
        liteModel: 'test-lite',
        apiKeyConfigured: true,
      }),
    };

    const agent = new VerifierAgent(pipelineProvider);
    const res = await agent.run(makeBrief(), makeValidSchema(true), makeExisting(), 1);

    expect(provider.requests).toHaveLength(1);
    expect(provider.requests[0]?.model).toBe('test-lite');
    expect(provider.requests[0]?.tools?.[0]?.name).toBe('submit_verifier_verdicts');
    expect(res.output.map((v) => v.lens)).toEqual([
      'spec-compliance',
      'diversity',
      'business-fidelity',
    ]);
    // warning-only verdict normalizes pass=true
    expect(res.output[0]?.pass).toBe(true);
    expect(res.inputTokens).toBe(300);
    expect(res.outputTokens).toBe(90);
    expect(res.cacheHitTokens).toBe(100);
  });

  it('short-circuits programmatic spec failure and omits existing when not diversity', async () => {
    const provider = new FakeProvider([
      [
        {
          type: 'tool_call',
          id: 'call-v2',
          name: 'submit_verifier_verdicts',
          arguments: JSON.stringify({
            verdicts: [{ lens: 'business-fidelity', pass: true, failures: [], summary: 'ok' }],
          }),
        },
        { type: 'done', usage: { inputTokens: 150, outputTokens: 40 } },
      ],
    ]);

    const pipelineProvider: AiTemplatePipelineProvider = {
      getProviderForTemplatePipeline: () => ({
        provider,
        model: 'test-pro',
        liteModel: 'test-lite',
        apiKeyConfigured: true,
      }),
    };

    const agent = new VerifierAgent(pipelineProvider);
    const res = await agent.run(makeBrief(), makeValidSchema(false), makeExisting(), 1, undefined, [
      'spec-compliance',
      'business-fidelity',
    ]);

    expect(provider.requests).toHaveLength(1);
    const rawUserMsg = provider.requests[0]?.messages[1]?.content;
    const userPrompt = typeof rawUserMsg === 'string' ? rawUserMsg : '';
    expect(userPrompt).not.toContain('已生成模板摘要');
    expect(res.output[0]).toMatchObject({ lens: 'spec-compliance', pass: false });
    expect(res.output[1]).toMatchObject({ lens: 'business-fidelity', pass: true });

    // If only spec-compliance was requested and programmatic check fails, 0 LLM calls happen
    const resSpecOnly = await agent.run(
      makeBrief(),
      makeValidSchema(false),
      makeExisting(),
      1,
      undefined,
      ['spec-compliance'],
    );
    expect(provider.requests).toHaveLength(1);
    expect(resSpecOnly.output[0]?.pass).toBe(false);
  });
});
