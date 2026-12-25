import type {
  AIProvider,
  ProviderCapabilities,
  ProviderRequest,
  ProviderStreamEvent,
} from '@shared/agent/contracts/provider';

import type { AiTemplatePipelineProvider } from '../../ai/pipelineProvider.port';
import type { ExistingTemplateSummary } from '../orchestrator/pipeline.types';
import { DesignerAgent } from './designer.agent';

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

function makeBriefArgs(overrides: Record<string, unknown> = {}) {
  return {
    templateId: 'coffee-club',
    name: '精品咖啡',
    tagline: '每日现磨',
    archetype: 'fresh',
    variant: 'standard',
    heroMode: 'date-strip',
    platform: 'mini-program',
    chrome: 'wechat',
    scenario: 'coffee subscription',
    audience: 'commuters',
    pages: [
      {
        id: 'home',
        name: '首页',
        kind: 'home',
        userTask: 'browse coffee',
        primaryAction: '下单',
      },
      { id: 'orders', name: '订单', kind: 'order', userTask: 'check orders' },
      { id: 'detail', name: '详情', kind: 'detail', userTask: 'view coffee' },
    ],
    cssVars: { '--accent': '#B45309' },
    componentTemplatesDraft: [],
    bottomTabs: [
      { targetPageId: 'home', label: '首页' },
      { targetPageId: 'orders', label: '订单' },
    ],
    category: 'commerce',
    displayCategory: 'commerce',
    whyArchetype: 'fresh suits daily coffee',
    whyHeroMode: 'date strip shows daily drops',
    diversitySignature: 'warm amber coffee strip',
    ...overrides,
  };
}

function makeExisting(): ExistingTemplateSummary[] {
  return [
    {
      templateId: 'existing-1',
      name: '茶饮店',
      archetype: 'editorial',
      heroMode: 'date-strip',
      displayCategory: 'commerce',
      diversitySignature: 'editorial tea',
      componentTemplateAliases: [],
      primaryHue: '#16A34A',
      layoutSignature: '',
    },
  ];
}

describe('DesignerAgent in-loop diversity guard', () => {
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('rejects saturated heroMode in-loop on attempt 1 and accepts revised brief', async () => {
    const provider = new FakeProvider([
      [
        {
          type: 'tool_call',
          id: 'call-1',
          name: 'submit_template_brief',
          arguments: JSON.stringify(makeBriefArgs({ heroMode: 'date-strip' })),
        },
        { type: 'done', usage: { inputTokens: 100, outputTokens: 50 } },
      ],
      [
        {
          type: 'tool_call',
          id: 'call-2',
          name: 'submit_template_brief',
          arguments: JSON.stringify(makeBriefArgs({ heroMode: 'function-grid' })),
        },
        { type: 'done', usage: { inputTokens: 120, outputTokens: 50, cacheHitTokens: 90 } },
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

    const agent = new DesignerAgent(pipelineProvider);
    const res = await agent.run({ prompt: '精品咖啡' }, undefined, 1, undefined, makeExisting());

    expect(provider.requests).toHaveLength(2);
    expect(provider.requests.every((request) => request.model === 'test-lite')).toBe(true);
    expect(res.output.heroMode).toBe('function-grid');
    expect(res.cacheHitTokens).toBe(90);
  });

  it('allows best-effort output on attempt 3 even when heroMode repeats', async () => {
    const provider = new FakeProvider([
      [
        {
          type: 'tool_call',
          id: 'call-3',
          name: 'submit_template_brief',
          arguments: JSON.stringify(makeBriefArgs({ heroMode: 'date-strip' })),
        },
        { type: 'done', usage: { inputTokens: 100, outputTokens: 50 } },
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

    const agent = new DesignerAgent(pipelineProvider);
    const res = await agent.run({ prompt: '精品咖啡' }, undefined, 3, undefined, makeExisting());

    expect(provider.requests).toHaveLength(1);
    expect(res.output.heroMode).toBe('date-strip');
  });
});
