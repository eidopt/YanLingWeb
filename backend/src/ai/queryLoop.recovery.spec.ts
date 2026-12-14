import type {
  AIProvider,
  ProviderCapabilities,
  ProviderMessage,
  ProviderRequest,
  ProviderStreamEvent,
  ProviderTool,
} from '@shared/agent/contracts/provider';
import { compactProviderMessages, QueryLoop } from '@shared/agent/runtime';

const capabilities: ProviderCapabilities = {
  supportsStreaming: true,
  supportsToolCalls: true,
  supportsParallelToolCalls: false,
  supportsStructuredOutput: false,
  supportsReasoningEffort: false,
  supportsServerSideContext: false,
  supportsForcedToolChoice: true,
  reasoningMode: 'none',
  cacheStrategy: 'none',
  supportsDeveloperRole: false,
};

const tool: ProviderTool = {
  name: 'editor_update_props',
  description: 'Update props',
  parameters: { type: 'object' },
};

class FakeProvider implements AIProvider {
  readonly name = 'fake';
  readonly requests: ProviderRequest[] = [];

  constructor(
    private readonly batches: ProviderStreamEvent[][],
    private readonly customCapabilities: ProviderCapabilities = capabilities,
  ) {}

  getCapabilities(): ProviderCapabilities {
    return this.customCapabilities;
  }

  async *stream(request: ProviderRequest): AsyncIterable<ProviderStreamEvent> {
    this.requests.push(structuredClone(request));
    await Promise.resolve();
    const batch = this.batches.shift() ?? [];
    for (const event of batch) {
      yield event;
    }
  }

  cancel(): void {
    // Test provider has no live request.
  }
}

function loop(
  provider: AIProvider,
  messages: ProviderMessage[] = [{ role: 'user', content: '改标题' }],
) {
  return new QueryLoop({
    provider,
    model: 'test-model',
    tools: [tool],
    toolSpecs: new Map([[tool.name, { name: tool.name, supportsParallel: false }]]),
    maxContextTokens: 128_000,
    isCancelled: () => false,
    onTextDelta: () => undefined,
    onToolEvent: () => undefined,
    toolExecutor: () => Promise.resolve({ output: JSON.stringify({ success: true }) }),
  }).run(messages);
}

describe('QueryLoop recovery', () => {
  it('retries a retryable error event before any output', async () => {
    const provider = new FakeProvider([
      [{ type: 'error', message: '429 rate limit' }],
      [
        { type: 'text_delta', text: '好的' },
        { type: 'done', stopReason: 'end_turn' },
      ],
    ]);

    const result = await loop(provider);

    expect(provider.requests).toHaveLength(2);
    expect(result.stopReason).toBe('completed');
    expect(result.finalText).toBe('好的');
    expect(result.error).toBeUndefined();
  });

  it('sends only new tool results when continuing an OpenAI response chain', async () => {
    const provider = new FakeProvider(
      [
        [
          {
            type: 'tool_call',
            id: 'call-1',
            name: 'editor_update_props',
            arguments: '{"nodeId":"title"}',
          },
          { type: 'done', stopReason: 'end_turn', response_id: 'resp-1' },
        ],
        [
          { type: 'text_delta', text: '已改' },
          { type: 'done', stopReason: 'end_turn', response_id: 'resp-2' },
        ],
      ],
      { ...capabilities, cacheStrategy: 'response_id' },
    );

    const result = await loop(provider, [
      { role: 'system', content: 'stable prompt' },
      { role: 'user', content: '改标题' },
    ]);

    expect(result.stopReason).toBe('completed');
    expect(result.responseId).toBe('resp-2');
    expect(provider.requests[0]?.cache).toBeUndefined();
    expect(provider.requests[0]?.messages.map((message) => message.role)).toEqual([
      'system',
      'user',
    ]);
    expect(provider.requests[1]?.cache).toEqual({ previousResponseId: 'resp-1' });
    expect(provider.requests[1]?.messages.map((message) => message.role)).toEqual(['tool_result']);
  });

  it('raises the output ceiling after an empty max_tokens stop', async () => {
    const provider = new FakeProvider([
      [{ type: 'done', stopReason: 'max_tokens' }],
      [
        { type: 'text_delta', text: '继续' },
        { type: 'done', stopReason: 'end_turn' },
      ],
    ]);

    const result = await loop(provider);

    expect(result.finalText).toBe('继续');
    expect(provider.requests[0]?.maxTokens).toBeUndefined();
    expect(provider.requests[1]?.maxTokens).toBe(8192);
  });

  it('skips microcompactMessages when cacheStrategy is set, and runs it when none', async () => {
    const longOutput = 'A'.repeat(1200);
    const makeMessages = (): ProviderMessage[] => {
      const msgs: ProviderMessage[] = [{ role: 'user', content: 'start' }];
      for (let i = 1; i <= 7; i += 1) {
        msgs.push({
          role: 'tool_call',
          content: '',
          toolCallId: `call-${i}`,
          toolName: 'editor_search_nodes',
          toolArguments: '{}',
        });
        msgs.push({
          role: 'tool_result',
          content: `${i}:${longOutput}`,
          toolCallId: `call-${i}`,
        });
      }
      return msgs;
    };

    const cachedProvider = new FakeProvider(
      [[{ type: 'text_delta', text: 'ok' }, { type: 'done', stopReason: 'end_turn' }]],
      { ...capabilities, cacheStrategy: 'prefix' },
    );
    await loop(cachedProvider, makeMessages());
    const cachedFirstResult = cachedProvider.requests[0]?.messages.find(
      (m) => m.role === 'tool_result' && m.toolCallId === 'call-1',
    );
    expect(typeof cachedFirstResult?.content).toBe('string');
    const cachedText =
      typeof cachedFirstResult?.content === 'string' ? cachedFirstResult.content : '';
    expect(cachedText).not.toContain('[Tool result truncated');

    const uncachedProvider = new FakeProvider(
      [[{ type: 'text_delta', text: 'ok' }, { type: 'done', stopReason: 'end_turn' }]],
      { ...capabilities, cacheStrategy: 'none' },
    );
    await loop(uncachedProvider, makeMessages());
    const uncachedFirstResult = uncachedProvider.requests[0]?.messages.find(
      (m) => m.role === 'tool_result' && m.toolCallId === 'call-1',
    );
    const uncachedText =
      typeof uncachedFirstResult?.content === 'string' ? uncachedFirstResult.content : '';
    expect(uncachedText).toContain('[Tool result truncated');
  });

  it('stores reasoningContent once and groups tool_call entries before tool_result', async () => {
    const provider = new FakeProvider([
      [
        { type: 'text_delta', text: '我来批量修改' },
        {
          type: 'tool_call',
          id: 'call-1',
          name: 'editor_update_props',
          arguments: '{"nodeId":"n1"}',
        },
        {
          type: 'tool_call',
          id: 'call-2',
          name: 'editor_update_props',
          arguments: '{"nodeId":"n2"}',
        },
        { type: 'done', stopReason: 'end_turn', reasoningContent: 'step-by-step reasoning' },
      ],
      [{ type: 'text_delta', text: '完成' }, { type: 'done', stopReason: 'end_turn' }],
    ]);

    const result = await loop(provider, [{ role: 'user', content: '改两处' }]);
    const secondReqRoles = provider.requests[1]?.messages.map((m) => m.role);
    expect(secondReqRoles).toEqual([
      'user',
      'assistant',
      'tool_call',
      'tool_call',
      'tool_result',
      'tool_result',
    ]);
    const reasoningOwners = result.messages.filter((m) => m.reasoningContent !== undefined);
    expect(reasoningOwners).toHaveLength(1);
    expect(reasoningOwners[0]?.role).toBe('assistant');

    // Also verify reasoningContent is attached once when there is no assistant text
    const toolOnlyProvider = new FakeProvider([
      [
        { type: 'tool_call', id: 'c1', name: 'editor_update_props', arguments: '{}' },
        { type: 'tool_call', id: 'c2', name: 'editor_update_props', arguments: '{}' },
        { type: 'done', stopReason: 'end_turn', reasoningContent: 'tool-only reasoning' },
      ],
      [{ type: 'text_delta', text: 'done' }, { type: 'done', stopReason: 'end_turn' }],
    ]);
    const toolOnlyResult = await loop(toolOnlyProvider, [{ role: 'user', content: 'go' }]);
    const toolOnlyReasoning = toolOnlyResult.messages.filter(
      (m) => m.reasoningContent !== undefined,
    );
    expect(toolOnlyReasoning).toHaveLength(1);
    expect(toolOnlyReasoning[0]?.role).toBe('tool_call');
    expect(toolOnlyReasoning[0]?.toolCallId).toBe('c1');
  });

  it('continues cross-turn response chain and recovers on stale response_id', async () => {
    const provider = new FakeProvider(
      [
        [{ type: 'error', message: '404 previous_response_id not found' }],
        [
          { type: 'text_delta', text: '已恢复' },
          { type: 'done', stopReason: 'end_turn', response_id: 'resp-fresh' },
        ],
      ],
      { ...capabilities, cacheStrategy: 'response_id' },
    );

    const messages: ProviderMessage[] = [
      { role: 'system', content: 'sys' },
      { role: 'user', content: 'turn 1' },
      { role: 'assistant', content: 'ok 1' },
      { role: 'user', content: 'turn 2' },
    ];

    const result = await new QueryLoop({
      provider,
      model: 'gpt-5',
      tools: [tool],
      toolSpecs: new Map([[tool.name, { name: tool.name, supportsParallel: false }]]),
      requestCache: { previousResponseId: 'resp-stale' },
      initialChainCursor: 3,
      isCancelled: () => false,
      onTextDelta: () => undefined,
      onToolEvent: () => undefined,
      toolExecutor: () => Promise.resolve({ output: '{}' }),
    }).run(messages);

    expect(result.stopReason).toBe('completed');
    expect(result.responseId).toBe('resp-fresh');
    expect(provider.requests).toHaveLength(2);
    // Attempt 1 sent only the delta user message with previousResponseId
    expect(provider.requests[0]?.cache).toEqual({ previousResponseId: 'resp-stale' });
    expect(provider.requests[0]?.messages).toEqual([{ role: 'user', content: 'turn 2' }]);
    // Attempt 2 invalidated chain and resent full messages without stale cache
    expect(provider.requests[1]?.cache).toBeUndefined();
    expect(provider.requests[1]?.messages).toHaveLength(4);
  });
});

describe('compactProviderMessages', () => {
  it('does not start the kept tail on an orphan tool result', () => {
    const messages: ProviderMessage[] = [
      { role: 'user', content: 'old goal' },
      {
        role: 'tool_call',
        content: '',
        toolCallId: 'call-9',
        toolName: 'editor_update_props',
        toolArguments: '{}',
      },
      { role: 'tool_result', content: '{"success":true}', toolCallId: 'call-9' },
      ...Array.from({ length: 11 }, (_, index) => ({
        role: 'user' as const,
        content: `note ${index}`,
      })),
    ];

    const compacted = compactProviderMessages(messages);
    const kept = compacted.slice(1);
    expect(kept[0]?.role).toBe('tool_call');
    expect(
      kept.some((message) => message.role === 'tool_result' && message.toolCallId === 'call-9'),
    ).toBe(true);
    expect(
      kept.some(
        (message) =>
          message.role === 'tool_result' &&
          !kept.some((call) => call.role === 'tool_call' && call.toolCallId === message.toolCallId),
      ),
    ).toBe(false);
  });
});
