import type { AIProvider } from './core/providers/types';

export const AI_TEMPLATE_PIPELINE_PROVIDER = 'AI_TEMPLATE_PIPELINE_PROVIDER';

export interface PipelineTokenUsageInput {
  inputTokens: number;
  outputTokens: number;
  cacheHitTokens?: number;
  cacheMissTokens?: number;
}

export interface AiTemplatePipelineProvider {
  getProviderForTemplatePipeline(): {
    provider: AIProvider;
    /** 页面骨架与并发填充可关闭深度思考，设计、验收与修复保留原配置。 */
    layoutProvider?: AIProvider;
    /** 所有生成、校验与修复请求使用同一快模型。 */
    liteModel: string;
    apiKeyConfigured: boolean;
  };
  recordTemplatePipelineTokenUsage?(
    ownerUserId: string,
    model: string,
    usage: PipelineTokenUsageInput,
  ): Promise<number | void | undefined>;
}
