import { Inject, Injectable, Logger } from '@nestjs/common';
import { buildCombinedVerifierSystemPrompt, type VerifierLens } from '@shared/agent/runtime';

import {
  AI_TEMPLATE_PIPELINE_PROVIDER,
  type AiTemplatePipelineProvider,
} from '../../ai/pipelineProvider.port';
import { validateGeneratedTemplateLayout } from '../../templates/templateLayoutValidation';
import type {
  DesignerOutput,
  ExistingTemplateSummary,
  PipelineStageRecord,
  SchemaOutput,
  VerifierFailure,
  VerifierVerdict,
} from '../orchestrator/pipeline.types';
import { runStructuredStage, type StageRunUsage } from '../orchestrator/runStage';
import { SUBMIT_COMBINED_VERIFIER_VERDICTS_TOOL } from '../tools/submitVerifierVerdict.tool';

const LENSES: readonly VerifierLens[] = [
  'spec-compliance',
  'diversity',
  'business-fidelity',
] as const;

/**
 * Stage 4 — Verifier
 *
 * 先跑程序化 spec-compliance 硬规则校验（零成本、确定性），若未通过直接 fail。
 * 其余需要语义审查的 lens 合并为单次结构化 LLM 调用（submit_verifier_verdicts），
 * 让大体积的 ThemeLayoutDocument 只需读一遍，大幅降低输入 token 与重复开销。
 */
@Injectable()
export class VerifierAgent {
  private readonly logger = new Logger(VerifierAgent.name);

  constructor(
    @Inject(AI_TEMPLATE_PIPELINE_PROVIDER)
    private readonly aiProvider: AiTemplatePipelineProvider,
  ) {}

  async run(
    brief: DesignerOutput,
    schema: SchemaOutput,
    existing: ExistingTemplateSummary[],
    attempt: number,
    ownerUserId?: string,
    lenses: readonly VerifierLens[] = LENSES,
    signal?: AbortSignal,
  ): Promise<PipelineStageRecord<VerifierVerdict[]>> {
    const start = Date.now();
    this.logger.debug(`verifier attempt=${attempt} schema=${schema.templateId}`);

    const {
      provider,
      liteModel: model,
      apiKeyConfigured,
    } = this.aiProvider.getProviderForTemplatePipeline();

    const usageTotal: StageRunUsage = { inputTokens: 0, outputTokens: 0, cacheHitTokens: 0 };
    const verdictByLens = new Map<VerifierLens, VerifierVerdict>();
    const llmLenses: VerifierLens[] = [];

    for (const lens of lenses) {
      if (lens === 'spec-compliance') {
        const programmatic = this.runProgrammaticSpecCheck(schema);
        if (!programmatic.pass) {
          verdictByLens.set(lens, programmatic);
          continue;
        }
      }
      llmLenses.push(lens);
    }

    if (llmLenses.length > 0) {
      if (!apiKeyConfigured) {
        this.logger.warn(
          `AI_API_KEY is not configured; verifier lenses=[${llmLenses.join(',')}] ` +
            'fall back to pass',
        );
        for (const lens of llmLenses) {
          verdictByLens.set(lens, {
            lens,
            pass: true,
            failures: [],
            summary: '未启用 LLM 检查',
          });
        }
      } else {
        const result = await runStructuredStage<VerifierVerdict[]>({
          provider,
          model,
          systemPrompt: buildCombinedVerifierSystemPrompt(llmLenses),
          userMessage: this.buildCombinedUserMessage(llmLenses, brief, schema, existing),
          tool: SUBMIT_COMBINED_VERIFIER_VERDICTS_TOOL,
          parse: (args) => this.parseCombinedVerdicts(args, llmLenses),
          aiProvider: this.aiProvider,
          ownerUserId,
          cacheKey: 'pipeline-verifier',
          signal,
        });
        usageTotal.inputTokens += result.usage.inputTokens;
        usageTotal.outputTokens += result.usage.outputTokens;
        usageTotal.cacheHitTokens += result.usage.cacheHitTokens;
        for (const verdict of result.output) {
          verdictByLens.set(verdict.lens, verdict);
        }
      }
    }

    const verdicts = lenses.map(
      (lens) =>
        verdictByLens.get(lens) ?? {
          lens,
          pass: true,
          failures: [],
          summary: '未返回该 lens 结果，默认通过',
        },
    );

    return {
      attempt,
      durationMs: Date.now() - start,
      inputTokens: usageTotal.inputTokens,
      outputTokens: usageTotal.outputTokens,
      cacheHitTokens: usageTotal.cacheHitTokens,
      output: verdicts,
    };
  }

  /**
   * 程序化校验 — 比 LLM 更确定，零 token 成本。
   * 只生成 error 级失败；warning 仍交给 LLM lens 做语义判断。
   */
  private runProgrammaticSpecCheck(schema: SchemaOutput): VerifierVerdict {
    // 与导入端 + schema-gen 同一套成品质量门槛（严格 schema + render smoke），
    // 保证三处校验不漂移。
    const check = validateGeneratedTemplateLayout(
      schema.document,
      (schema.document as { componentTemplates?: unknown }).componentTemplates as
        | Record<string, unknown>
        | undefined,
    );
    if (check.valid) {
      return { lens: 'spec-compliance', pass: true, failures: [], summary: '程序化校验通过' };
    }
    const failures: VerifierFailure[] = check.errors.slice(0, 20).map((e) => ({
      rule: e.code,
      severity: 'error',
      description: e.message,
      location: e.path,
    }));
    return {
      lens: 'spec-compliance',
      pass: false,
      failures,
      summary: `程序化校验 ${check.errors.length} 个 error`,
    };
  }

  private buildCombinedUserMessage(
    lenses: readonly VerifierLens[],
    brief: DesignerOutput,
    schema: SchemaOutput,
    existing: ExistingTemplateSummary[],
  ): string {
    const compactDoc = this.buildCompactDocumentForVerifier(schema.document);
    const documentSerialized = JSON.stringify(compactDoc, (key, value: unknown) =>
      key === 'meta' ? undefined : value,
    );
    // 控制 prompt 长度 — verifier 不需要看完整 brief，只要关键字段
    const briefDigest = {
      templateId: brief.templateId,
      archetype: brief.archetype,
      heroMode: brief.heroMode,
      platform: brief.platform,
      chrome: brief.chrome,
      bottomTabs: brief.bottomTabs,
      sharedExample: brief.sharedExample,
      scenario: brief.scenario,
      audience: brief.audience,
      diversitySignature: brief.diversitySignature,
      pages: brief.pages.map((p) => ({ id: p.id, kind: p.kind, userTask: p.userTask })),
    };

    const parts: string[] = [
      '原始 brief 摘要：',
      '```json',
      JSON.stringify(briefDigest, null, 2),
      '```',
      '',
      '本次生成的 ThemeLayoutDocument 摘要：',
      '```json',
      documentSerialized,
      '```',
    ];

    if (lenses.includes('diversity')) {
      parts.push('', '已生成模板摘要：', '```json', JSON.stringify(existing, null, 2), '```');
    }

    parts.push('', `请一次性完成以下审查视角并返回 verdicts：${lenses.join(', ')}。`);
    if (lenses.includes('spec-compliance')) {
      parts.push(
        '- spec-compliance：审查生成结果是否真正落地 archetype 和 heroMode，以及跨页导航与设计规则是否符合要求。',
      );
    }
    if (lenses.includes('diversity')) {
      parts.push(
        '- diversity：审查生成结果的视觉差异化，重点比对 hero 结构、componentTemplates、cssVars 主色相。',
      );
    }
    if (lenses.includes('business-fidelity')) {
      parts.push('- business-fidelity：审查页面是否真正服务于声称的业务场景。');
      if (brief.sharedExample) {
        parts.push(
          '仅要求 sharedExample.pageIds 指定的页面展示主对象，核对名称、日期、地点、规格、单价及数量合计。' +
            '同一主对象信息矛盾须报 error 并指出节点和正确值。其他推荐或历史记录允许不同。',
        );
      }
    }

    return parts.join('\n');
  }

  /**
   * 精简送入 Verifier LLM 的文档负载：移除体积庞大的内置 CORE_COMPONENTS 静态目录、
   * 与 pages[0].layout 重复的顶层 layout、与 cssVars 重复的 style，以及冗长生图 prompt，
   * 可将 Verifier token 负载压降一半以上同时完整保留所有页面结构、props、交互与主题色。
   */
  private buildCompactDocumentForVerifier(
    document: SchemaOutput['document'],
  ): Record<string, unknown> {
    const raw = document as unknown as Record<string, unknown>;
    const rawComponents = Array.isArray(raw.components) ? raw.components : [];
    const customComponents = rawComponents.filter((comp) => {
      const alias =
        comp && typeof comp === 'object' ? (comp as { alias?: unknown }).alias : undefined;
      return typeof alias === 'string' && !alias.startsWith('core.');
    });
    const rawAssets: unknown[] = Array.isArray(raw.visualAssets)
      ? (raw.visualAssets as unknown[])
      : [];
    const compactAssets = rawAssets.map((asset): unknown => {
      if (!asset || typeof asset !== 'object') {
        return asset;
      }
      const item = asset as Record<string, unknown>;
      const promptStr = typeof item.prompt === 'string' ? item.prompt.trim() : '';
      return {
        id: item.id,
        nodeId: item.nodeId,
        pageId: item.pageId,
        role: item.role,
        provider: item.provider,
        status: item.status ?? 'pending',
        alt: item.alt,
        ...(promptStr ? { prompt: promptStr.slice(0, 48) } : {}),
      };
    });

    return {
      themeId: raw.themeId,
      themeName: raw.themeName,
      description: raw.description,
      defaultPageId: raw.defaultPageId,
      cssVars: raw.cssVars,
      ...(customComponents.length > 0 ? { customComponents } : {}),
      componentTemplates: raw.componentTemplates ?? {},
      visualAssets: compactAssets,
      pages: raw.pages,
    };
  }

  private parseCombinedVerdicts(
    args: Record<string, unknown>,
    expectedLenses: readonly VerifierLens[],
  ): VerifierVerdict[] {
    if (!Array.isArray(args.verdicts) || args.verdicts.length === 0) {
      throw new Error('verifier verdicts 必须是非空数组');
    }
    const expectedSet = new Set<VerifierLens>(expectedLenses);
    const parsedByLens = new Map<VerifierLens, VerifierVerdict>();

    for (let i = 0; i < args.verdicts.length; i += 1) {
      const rawVerdicts: unknown[] = args.verdicts;
      const entry = rawVerdicts[i];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new Error(`verifier verdicts[${i}] 必须是对象`);
      }
      const item = entry as Record<string, unknown>;
      const rawLens = typeof item.lens === 'string' ? item.lens : '';
      if (!expectedSet.has(rawLens as VerifierLens)) {
        continue;
      }
      const lens = rawLens as VerifierLens;
      parsedByLens.set(lens, this.parseVerdict(item, lens));
    }

    const missing = expectedLenses.filter((lens) => !parsedByLens.has(lens));
    if (missing.length > 0) {
      throw new Error(`verifier verdicts 缺少视角: ${missing.join(', ')}`);
    }

    return expectedLenses.flatMap((lens) => {
      const verdict = parsedByLens.get(lens);
      return verdict ? [verdict] : [];
    });
  }

  private parseVerdict(args: Record<string, unknown>, lens: VerifierLens): VerifierVerdict {
    if (typeof args.pass !== 'boolean') {
      throw new Error(`verifier verdict 字段 "pass" 必须是 boolean`);
    }
    if (typeof args.summary !== 'string') {
      throw new Error(`verifier verdict 字段 "summary" 必须是 string`);
    }
    const failuresRaw = Array.isArray(args.failures) ? args.failures : [];
    const failures: VerifierFailure[] = failuresRaw.map((f, i) => {
      if (!f || typeof f !== 'object') {
        throw new Error(`verifier failures[${i}] 必须是对象`);
      }
      const item = f as Record<string, unknown>;
      const severity = item.severity;
      if (severity !== 'error' && severity !== 'warning') {
        throw new Error(`verifier failures[${i}].severity 必须是 "error" 或 "warning"`);
      }
      const str = (key: string): string => (typeof item[key] === 'string' ? item[key] : '');
      return {
        rule: str('rule'),
        severity,
        description: str('description'),
        location: typeof item.location === 'string' ? item.location : undefined,
      };
    });
    const hasError = failures.some((f) => f.severity === 'error');
    const pass = failures.length > 0 ? !hasError : args.pass;
    return { lens, pass, failures, summary: args.summary };
  }
}
