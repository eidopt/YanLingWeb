import type {
  AIProvider,
  ProviderMessage,
  ProviderRequest,
  ProviderTool,
  ProviderToolChoice,
  StreamEventDone,
} from './provider';

export interface PendingToolCall {
  id: string;
  name: string;
  arguments: string;
}

export interface ToolResult {
  output: string;
  action?: 'done';
}

export interface ToolSpec {
  name: string;
  supportsParallel?: boolean;
}

export interface QueryLoopConfig {
  provider: AIProvider;
  model: string;
  tools: ProviderTool[];
  toolSpecs: Map<string, ToolSpec>;
  toolExecutor: (name: string, args: Record<string, unknown>) => Promise<ToolResult>;
  onTextDelta: (text: string) => void;
  onReasoningDelta?: (delta: string) => void;
  onToolEvent: (event: { name: string; status: 'start' | 'done' | 'error'; detail?: string }) => void;
  onContextCompacted?: () => void;
  onError?: (msg: string) => void;
  onUsage?: (usage: NonNullable<StreamEventDone['usage']>, request: ProviderRequest) => void | Promise<void>;
  toolChoice?: ProviderToolChoice;
  requestCache?: ProviderRequest['cache'];
  requestCacheKey?: string;
  /** Index into initial `messages` where the current turn begins when continuing a response chain. */
  initialChainCursor?: number;
  signal?: AbortSignal;
  maxIterations?: number;
  /** 模型上下文窗口上限（token）。超过 70% 时主动压缩以避免 PTL 错误。默认 128_000。 */
  maxContextTokens?: number;
  isCancelled: () => boolean;
}

export interface QueryResult {
  messages: ProviderMessage[];
  finalText: string;
  iterations: number;
  stopReason: 'completed' | 'max_iterations' | 'error' | 'cancelled';
  error?: string;
  responseId?: string;
}
