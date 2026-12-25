import type {
  AgentConversationMessage,
  AgentPageContext,
  ThemeComponentDescriptor,
  ThemeLayoutDocument,
  ThemeLayoutNode,
} from '@shared/agent/contracts/agent';
import {
  type AgentTemplateKnowledgeContext,
  buildConversationContextMessages,
  buildEditorCustomComponentsContext,
  buildEditorFollowUpVolatileContext,
  buildEditorMinimalVolatileContext,
  buildEditorStablePrefixContext,
  buildEditorTrimmedVolatileContext,
  compileSemanticEditorInstruction,
  EDITOR_COPILOT_SYSTEM_PROMPT,
  formatUiDesignSkillContextForPrompt,
  inferUiDesignSkillContext,
  isSemanticEditorInstruction,
  type SemanticEditorInstruction,
  summarizeTemplateAgentKnowledge,
  type TemplateProfile,
} from '@shared/agent/runtime';
import { indexPage } from '@shared/theme-layout/nodeSemantics';

import { createCacheStrategy } from './core/providers/cacheStrategy';
import type { AIProvider, ProviderRequest, ProviderTool } from './core/providers/types';
import { EDITOR_EDIT_TOOLS } from './tools/editorEdit.tool';

export type StreamRequest = ProviderRequest;

export interface EditorAgentStreamRequest {
  model?: string;
  prompt: string;
  document: ThemeLayoutDocument;
  pages?: AgentPageContext[];
  conversation?: AgentConversationMessage[];
  selectedNode?: ThemeLayoutNode | null;
  viewIndex?: import('@shared/theme-layout/nodeSemantics').CanvasViewIndex;
  selectedDescriptor?: ThemeComponentDescriptor | null;
  clarificationChoice?: unknown;
}

export interface StreamSseEvent {
  data: string;
}

export interface EditorToolInput {
  operations?: unknown;
  reason?: unknown;
}

export interface EditorToolInputWithWarnings extends EditorToolInput {
  warnings?: string[];
}

export interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface ProviderCacheOptions {
  conversationId?: string;
  previousResponseId?: string;
}

interface ClarificationChoiceRecord {
  value?: unknown;
}

interface RequiredClarificationChoiceRecord {
  value: string;
}

interface OperationTypeRecord {
  type?: unknown;
}

interface SemanticOperationRecord {
  type: string;
}

export interface EditorSseEventPayload {
  type: string;
  data: unknown;
}

export type PipelineStageName = 'designer' | 'critic' | 'schema' | 'verifier';

export interface PipelineStagePayload {
  stage: PipelineStageName;
  attempt: number;
  durationMs?: number;
  status?: 'ok' | 'failed';
  error?: string;
}

export interface SaveGeneratedTemplateResult {
  templateId: string;
  action: 'created' | 'updated';
}

export interface EditorAgentStreamRequestCandidate extends Partial<EditorAgentStreamRequest> {
  messages?: unknown;
}

// 简单内存限流器：每个用户在一个窗口内最多 N 次请求。
export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX = 10;
/**
 * 在共享的内存限流 map 上执行限流检查（与原 checkRateLimit 行为一致）。
 */
export function checkRateLimit(rateLimitMap: Map<string, RateLimitEntry>, userId: string): void {
  const now = Date.now();
  if (rateLimitMap.size > 256) {
    for (const [key, value] of rateLimitMap) {
      if (now > value.resetAt) {
        rateLimitMap.delete(key);
      }
    }
  }
  const entry = rateLimitMap.get(userId);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(userId, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return;
  }

  entry.count += 1;
  if (entry.count > RATE_LIMIT_MAX) {
    throw new Error(`Rate limit exceeded: max ${RATE_LIMIT_MAX} requests per minute`);
  }
}

export function withRequestScopedCache(
  provider: AIProvider,
  req: StreamRequest,
  cacheOptions?: ProviderCacheOptions,
): StreamRequest {
  const caps = provider.getCapabilities();
  const strategy = createCacheStrategy(caps.cacheStrategy);
  const withRequest = strategy.applyToRequest(req, cacheOptions);
  const withMessages = strategy.applyToMessages(withRequest.messages, cacheOptions);
  return { ...withRequest, messages: withMessages };
}

export function editorToolSpecs(tools: readonly ProviderTool[] = EDITOR_EDIT_TOOLS) {
  return new Map(
    tools.map((tool) => [
      tool.name,
      { name: tool.name, supportsParallel: tool.name === 'editor_search_nodes' },
    ]),
  );
}

export function extractClarificationChoiceText(clarificationChoice: unknown): string {
  return clarificationChoice &&
    typeof clarificationChoice === 'object' &&
    'value' in clarificationChoice &&
    typeof (clarificationChoice as ClarificationChoiceRecord).value === 'string'
    ? (clarificationChoice as RequiredClarificationChoiceRecord).value
    : '';
}

export function compileSemanticEditorOperations(
  edit: EditorToolInput,
  document: ThemeLayoutDocument | undefined,
  profile: TemplateProfile | undefined,
): EditorToolInputWithWarnings {
  if (!Array.isArray(edit.operations) || !document) {
    return edit;
  }

  const operations: unknown[] = [];
  const warnings: string[] = [];
  for (const operation of edit.operations) {
    if (
      operation &&
      typeof operation === 'object' &&
      typeof (operation as OperationTypeRecord).type === 'string' &&
      isSemanticEditorInstruction(operation as SemanticOperationRecord)
    ) {
      const compiled = compileSemanticEditorInstruction(
        document,
        operation as SemanticEditorInstruction,
        profile,
      );
      if (!compiled.success || !compiled.data) {
        throw new Error(JSON.stringify(compiled.error));
      }
      operations.push(...compiled.data.operations);
      warnings.push(...compiled.data.warnings);
      continue;
    }
    operations.push(operation);
  }

  return {
    ...edit,
    operations,
    ...(warnings.length ? { warnings } : {}),
  };
}

export function assertEditorOperations(input: EditorToolInput): void {
  if (!Array.isArray(input.operations)) {
    throw new Error('editor tool requires an operations array');
  }

  for (const operation of input.operations) {
    if (!operation || typeof operation !== 'object') {
      throw new Error('Each editor operation must be an object');
    }
  }
}

export function isEditorAgentStreamRequest(value: unknown): value is EditorAgentStreamRequest {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const input = value as EditorAgentStreamRequestCandidate;
  return (
    typeof input.prompt === 'string' &&
    Boolean(input.document) &&
    typeof input.document === 'object' &&
    !Array.isArray(input.messages)
  );
}

const COMPLEX_EDITOR_PROMPT_PATTERN =
  /新建|创建|新增|添加|插入|移动|替换|重构|重做|整页|页面|全部|所有|批量|导航|主题色|样式体系|布局|create\s+page|add\s+page|insert|move|replace|refactor|batch|all\b/i;

const SIMPLE_SINGLE_NODE_EDIT_PATTERN =
  /改|修改|换成|换为|改成|变为|设为|替换文案|文案|标题|文字|按钮|标签|占位|提示|颜色|禁用|启用|删除|删掉|去掉|移除|隐藏|rename|change|update|edit|set|delete|remove|disable|enable/i;

export function selectTemplateGenerationModel(config: {
  provider: string;
  models: { pro: string; lite?: string };
}): string {
  const { lite, pro } = config.models;
  if (lite) {
    return lite;
  }
  return config.provider === 'openaiCompatible' && pro === 'deepseek-v4-pro'
    ? 'deepseek-v4-flash'
    : pro;
}

export function selectEditorTurnModel(params: {
  requestedModel?: string;
  models: { pro: string; lite?: string };
  prompt: string;
  hasBoundTarget: boolean;
  hasClarificationChoice: boolean;
}): string {
  const { requestedModel, models, prompt, hasBoundTarget, hasClarificationChoice } = params;
  if (!models.lite) {
    return models.pro;
  }
  if (requestedModel && requestedModel === models.lite) {
    return models.lite;
  }
  const trimmed = prompt.trim();
  if (
    hasBoundTarget &&
    !hasClarificationChoice &&
    trimmed.length > 0 &&
    trimmed.length <= 80 &&
    !COMPLEX_EDITOR_PROMPT_PATTERN.test(trimmed) &&
    SIMPLE_SINGLE_NODE_EDIT_PATTERN.test(trimmed)
  ) {
    return models.lite;
  }
  return models.pro;
}

/**
 * 组装结构化编辑器流的稳定上下文、prefix 消息与最终用户消息。
 * 纯函数：所有输入显式传入，行为与原 runStructuredEditorStream 内联逻辑一致。
 */
export function buildStructuredEditorMessages(params: {
  req: EditorAgentStreamRequest;
  prompt: string;
  selectedChoiceText: string;
  providerLog: StreamRequest['messages'];
  templateKnowledge: AgentTemplateKnowledgeContext;
  boundTargetText?: string;
}): {
  prefixMessages: StreamRequest['messages'];
  messages: StreamRequest['messages'];
  effectiveTemplateProfile: TemplateProfile | undefined;
} {
  const { req, prompt, selectedChoiceText, providerLog, templateKnowledge, boundTargetText } =
    params;
  const isFollowUpTurn = providerLog.length > 0;
  const skillContext = inferUiDesignSkillContext(prompt);
  const fallbackConversation = isFollowUpTurn
    ? []
    : buildConversationContextMessages(req.conversation);
  const templateKnowledgeContext = isFollowUpTurn
    ? ''
    : summarizeTemplateAgentKnowledge(templateKnowledge);
  const customComponentsContext = isFollowUpTurn
    ? ''
    : buildEditorCustomComponentsContext(req.document.components);
  const stableEditorContext = buildEditorStablePrefixContext(req.document.components);
  const effectiveTemplateProfile = templateKnowledge.effectiveProfile
    ? (templateKnowledge.effectiveProfile as TemplateProfile)
    : undefined;
  const prefixMessages: StreamRequest['messages'] = [
    { role: 'system', content: EDITOR_COPILOT_SYSTEM_PROMPT },
    { role: 'system', content: stableEditorContext },
  ];
  const volatileContext = selectedChoiceText
    ? buildEditorMinimalVolatileContext(
        req.document,
        req.pages,
        req.selectedNode,
        req.selectedDescriptor,
      )
    : isFollowUpTurn
      ? buildEditorFollowUpVolatileContext(
          req.document,
          req.pages,
          req.selectedNode,
          req.selectedDescriptor,
          prompt,
        )
      : buildEditorTrimmedVolatileContext(
          req.document,
          req.pages,
          req.selectedNode,
          req.selectedDescriptor,
          prompt,
        );
  const visible =
    req.viewIndex && /左|右|上方|下方|旁边|第.+[行列个]|可见|屏幕/.test(prompt)
      ? indexPage(req.document.layout, req.document.defaultPageId, req.viewIndex)
          .filter((e) => e.bounds?.visible && !e.node.children?.length)
          .slice(0, 8)
          .map(({ node, role, bounds }) => [
            node.id,
            role,
            bounds?.x,
            bounds?.y,
            bounds?.width,
            bounds?.height,
          ])
      : [];
  const messages: StreamRequest['messages'] = [
    ...prefixMessages,
    ...providerLog,
    ...fallbackConversation,
    {
      role: 'user',
      content: [
        'Current turn context:',
        '',
        isFollowUpTurn ? '' : formatUiDesignSkillContextForPrompt(skillContext),
        customComponentsContext ? ['', customComponentsContext].join('\n') : '',
        templateKnowledgeContext ? ['', templateKnowledgeContext].join('\n') : '',
        '',
        volatileContext,
        visible.length
          ? 'Visible sample [id,role,x,y,w,h] in phone pixels: ' + JSON.stringify(visible)
          : '',
        req.viewIndex
          ? 'Use editor_search_nodes for positions. Row/column are 1-based. ' +
            'Use side + anchorId. Never guess an ID or fall back to the root.'
          : '',
        selectedChoiceText
          ? ['', 'Confirmed clarification choice:', selectedChoiceText].join('\n')
          : '',
        boundTargetText ? ['', boundTargetText].join('\n') : '',
        '',
        'User request:',
        prompt,
      ]
        .filter(Boolean)
        .join('\n'),
    },
  ];

  return { prefixMessages, messages, effectiveTemplateProfile };
}
