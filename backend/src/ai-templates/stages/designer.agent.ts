import { Inject, Injectable, Logger } from '@nestjs/common';
import { STAGE_DESIGNER_SYSTEM_PROMPT } from '@shared/agent/runtime';

import {
  AI_TEMPLATE_PIPELINE_PROVIDER,
  type AiTemplatePipelineProvider,
} from '../../ai/pipelineProvider.port';
import type {
  ArchetypeVariant,
  DesignerOutput,
  ExistingTemplateSummary,
  PipelineStageRecord,
  TemplateSeed,
} from '../orchestrator/pipeline.types';
import { runStructuredStage } from '../orchestrator/runStage';
import { SUBMIT_TEMPLATE_BRIEF_TOOL } from '../tools/submitTemplateBrief.tool';
import { parseSharedExample } from './sharedExample';

const VALID_ARCHETYPES = new Set(['fresh', 'immersive', 'editorial', 'vibrant', 'dark-pro']);
const VALID_VARIANTS = new Set<ArchetypeVariant>([
  'standard',
  'compact',
  'spacious',
  'borderless',
  'waterfall',
  'overlap',
  'gradient-mask',
  'float-card',
  'split-diagonal',
  'layered-stack',
]);
const VALID_HERO_MODES = new Set([
  'date-strip',
  'function-grid',
  'cover-story',
  'metric-dashboard',
  'story-ring',
  'dual-column',
  'timer-banner',
  'search-filter',
]);
const VALID_PLATFORMS = new Set(['mini-program', 'mobile-app', 'web']);
const VALID_CHROMES = new Set(['wechat', 'app', 'none']);

/**
 * Stage 1 — Designer
 *
 * 把 TemplateSeed 扩展成完整设计 brief。通过 submit_template_brief 工具
 * 强制结构化输出。
 */
@Injectable()
export class DesignerAgent {
  private readonly logger = new Logger(DesignerAgent.name);

  constructor(
    @Inject(AI_TEMPLATE_PIPELINE_PROVIDER)
    private readonly aiProvider: AiTemplatePipelineProvider,
  ) {}

  async run(
    seed: TemplateSeed,
    reviseSuggestion: string | undefined,
    attempt: number,
    ownerUserId?: string,
    existing?: ExistingTemplateSummary[],
    signal?: AbortSignal,
  ): Promise<PipelineStageRecord<DesignerOutput>> {
    const start = Date.now();
    const {
      provider,
      liteModel: model,
      apiKeyConfigured,
    } = this.aiProvider.getProviderForTemplatePipeline();
    if (!apiKeyConfigured) {
      throw new Error('AI_API_KEY 未配置 — Designer 无法运行');
    }

    const userMessage = this.buildUserMessage(seed, reviseSuggestion, existing);
    this.logger.debug(`designer attempt=${attempt} seed=${seed.prompt}`);

    const result = await runStructuredStage<DesignerOutput>({
      provider,
      model,
      systemPrompt: STAGE_DESIGNER_SYSTEM_PROMPT,
      userMessage,
      tool: SUBMIT_TEMPLATE_BRIEF_TOOL,
      parse: (args) => {
        const brief = this.parseBrief(args);
        const ids = new Set(brief.pages.map((page) => page.id));
        if (ids.size < 3 || ids.size !== brief.pages.length || ids.has('') || ids.size > 6) {
          throw new Error('请提供 3 至 6 个页面，每页的 id 非空且不可重复');
        }
        const example = parseSharedExample(args.sharedExample, ids);
        if (example) {
          brief.sharedExample = example;
        }
        const labels = new Set(brief.bottomTabs.map((tab) => tab.label));
        if (
          labels.size !== brief.bottomTabs.length ||
          labels.has('') ||
          brief.bottomTabs.some((tab) => !ids.has(tab.targetPageId))
        ) {
          throw new Error('底栏标签必须非空且唯一，每个 targetPageId 必须对应 pages 中的页面');
        }
        if (attempt < 3 && existing && existing.length > 0) {
          this.assertDiversityQuotaInLoop(brief, seed, existing);
        }
        return brief;
      },
      aiProvider: this.aiProvider,
      ownerUserId,
      cacheKey: 'pipeline-designer',
      signal,
    });

    return {
      attempt,
      durationMs: Date.now() - start,
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      cacheHitTokens: result.usage.cacheHitTokens,
      output: result.output,
    };
  }

  private buildUserMessage(
    seed: TemplateSeed,
    revise: string | undefined,
    existing?: ExistingTemplateSummary[],
  ): string {
    const payload: Record<string, unknown> = {
      seed: {
        prompt: seed.prompt,
        platform: seed.platform ?? null,
        displayCategory: seed.displayCategory ?? null,
        forceArchetype: seed.forceArchetype ?? null,
        forceHeroMode: seed.forceHeroMode ?? null,
      },
    };
    if (existing && existing.length > 0) {
      payload.diversityConstraints = this.buildDiversityConstraints(seed, existing);
    }
    if (revise) {
      payload.previousAttemptFailed = true;
      payload.reviseSuggestion = revise;
    }
    return [
      '请根据下方 seed 输出一份完整的设计 brief，通过 submit_template_brief' + ' 工具一次提交。',
      revise
        ? '注意：上一次产出被审查拒绝，请按 reviseSuggestion 调整 archetype' + ' 或 heroMode。'
        : '',
      '',
      '```json',
      JSON.stringify(payload, null, 2),
      '```',
    ]
      .filter(Boolean)
      .join('\n');
  }

  private buildDiversityConstraints(
    seed: TemplateSeed,
    existing: ExistingTemplateSummary[],
  ): Record<string, unknown> {
    const scoped = seed.displayCategory
      ? existing.filter((e) => e.displayCategory === seed.displayCategory)
      : existing;

    const heroCounts: Record<string, number> = {};
    for (const mode of VALID_HERO_MODES) {
      heroCounts[mode] = 0;
    }
    for (const item of scoped) {
      if (item.heroMode in heroCounts) {
        heroCounts[item.heroMode] += 1;
      }
    }
    const minHeroCount = Math.min(...Object.values(heroCounts));
    const recommendedHeroModes = [...VALID_HERO_MODES].filter(
      (mode) => heroCounts[mode] === minHeroCount,
    );

    const archCounts: Record<string, number> = {};
    for (const arch of VALID_ARCHETYPES) {
      archCounts[arch] = 0;
    }
    for (const item of scoped) {
      if (item.archetype in archCounts) {
        archCounts[item.archetype] += 1;
      }
    }
    const minArchCount = Math.min(...Object.values(archCounts));
    const archQuota = Math.max(2, minArchCount + 1);
    const recommendedArchetypes = [...VALID_ARCHETYPES].filter(
      (arch) => archCounts[arch] < archQuota,
    );

    const usedPrimaryHues = Array.from(
      new Set(scoped.map((item) => item.primaryHue).filter(Boolean)),
    );
    const usedComponentAliases = Array.from(
      new Set(existing.flatMap((item) => item.componentTemplateAliases)),
    ).slice(0, 20);

    return {
      category: seed.displayCategory ?? 'all',
      existingCountInCategory: scoped.length,
      heroModeCounts: heroCounts,
      recommendedHeroModes,
      archetypeCounts: archCounts,
      recommendedArchetypes,
      usedPrimaryHues,
      usedComponentAliases,
      rule:
        '优先从 recommendedHeroModes 与 recommendedArchetypes 选择，' +
        '避开 usedPrimaryHues 与 usedComponentAliases。',
    };
  }

  private assertDiversityQuotaInLoop(
    brief: DesignerOutput,
    seed: TemplateSeed,
    existing: ExistingTemplateSummary[],
  ): void {
    const scoped = existing.filter((e) => e.displayCategory === brief.displayCategory);

    if (!seed.forceHeroMode) {
      const heroCounts = new Map<string, number>();
      for (const mode of VALID_HERO_MODES) {
        heroCounts.set(mode, 0);
      }
      for (const item of scoped) {
        if (heroCounts.has(item.heroMode)) {
          heroCounts.set(item.heroMode, (heroCounts.get(item.heroMode) ?? 0) + 1);
        }
      }
      const minHeroCount = Math.min(...heroCounts.values());
      const currentHeroCount = heroCounts.get(brief.heroMode) ?? 0;
      if (currentHeroCount >= Math.max(1, minHeroCount + 1)) {
        const recommended = [...VALID_HERO_MODES].filter(
          (mode) => (heroCounts.get(mode) ?? 0) === minHeroCount,
        );
        throw new Error(
          `heroMode "${brief.heroMode}" 在 "${brief.displayCategory}" 下已饱和，` +
            `请改用: ${recommended.join(', ')}`,
        );
      }
    }

    if (!seed.forceArchetype) {
      const archCounts = new Map<string, number>();
      for (const arch of VALID_ARCHETYPES) {
        archCounts.set(arch, 0);
      }
      for (const item of scoped) {
        if (archCounts.has(item.archetype)) {
          archCounts.set(item.archetype, (archCounts.get(item.archetype) ?? 0) + 1);
        }
      }
      const minArchCount = Math.min(...archCounts.values());
      const archQuota = Math.max(2, minArchCount + 1);
      const currentArchCount = archCounts.get(brief.archetype) ?? 0;
      if (currentArchCount >= archQuota) {
        const recommended = [...VALID_ARCHETYPES].filter(
          (arch) => (archCounts.get(arch) ?? 0) < archQuota,
        );
        throw new Error(
          `archetype "${brief.archetype}" 在 "${brief.displayCategory}" 下已达配额上限，` +
            `请改用: ${recommended.join(', ')}`,
        );
      }
    }

    const usedAliases = new Set(existing.flatMap((item) => item.componentTemplateAliases));
    const collided = brief.componentTemplatesDraft
      .map((c) => c.alias)
      .filter((alias) => usedAliases.has(alias));
    if (collided.length > 0) {
      throw new Error(
        `componentTemplatesDraft alias 与已有模板冲突: ${collided.join(', ')}，请更换全新别名或传 []`,
      );
    }
  }

  private parseBrief(args: Record<string, unknown>): DesignerOutput {
    const requireString = (key: string): string => {
      const v = args[key];
      if (typeof v !== 'string' || v.length === 0) {
        throw new Error(`Designer brief 缺少字段 "${key}"`);
      }
      return v;
    };
    const requireEnum = <T extends string>(key: string, valid: Set<string>): T => {
      const v = requireString(key);
      if (!valid.has(v)) {
        throw new Error(`Designer brief 字段 "${key}" 值 "${v}" 不在合法枚举内`);
      }
      return v as T;
    };
    const requireArray = (key: string): unknown[] => {
      const v = args[key];
      if (!Array.isArray(v)) {
        throw new Error(`Designer brief 字段 "${key}" 必须是数组`);
      }
      return v;
    };
    const requireObject = (key: string): Record<string, unknown> => {
      const v = args[key];
      if (!v || typeof v !== 'object' || Array.isArray(v)) {
        throw new Error(`Designer brief 字段 "${key}" 必须是对象`);
      }
      return v as Record<string, unknown>;
    };

    return {
      templateId: requireString('templateId'),
      name: requireString('name'),
      tagline: requireString('tagline'),
      archetype: requireEnum('archetype', VALID_ARCHETYPES),
      variant: requireEnum('variant', VALID_VARIANTS),
      heroMode: requireEnum('heroMode', VALID_HERO_MODES),
      platform: requireEnum('platform', VALID_PLATFORMS),
      chrome: requireEnum('chrome', VALID_CHROMES),
      scenario: requireString('scenario'),
      audience: requireString('audience'),
      pages: requireArray('pages').map((p, i) => {
        if (!p || typeof p !== 'object') {
          throw new Error(`Designer brief pages[${i}] 必须是对象`);
        }
        const page = p as Record<string, unknown>;
        const str = (key: string): string =>
          typeof page[key] === 'string' ? page[key].trim() : '';
        return {
          id: str('id'),
          name: str('name'),
          kind: str('kind'),
          userTask: str('userTask'),
          primaryAction: typeof page.primaryAction === 'string' ? page.primaryAction : undefined,
        };
      }),
      cssVars: Object.fromEntries(
        Object.entries(requireObject('cssVars')).map(([k, v]) => [k, String(v)]),
      ),
      componentTemplatesDraft: Array.isArray(args.componentTemplatesDraft)
        ? args.componentTemplatesDraft.map((c, i) => {
            if (!c || typeof c !== 'object') {
              throw new Error(`Designer brief componentTemplatesDraft[${i}] 必须是对象`);
            }
            const item = c as Record<string, unknown>;
            const str = (key: string): string => (typeof item[key] === 'string' ? item[key] : '');
            return { alias: str('alias'), role: str('role'), description: str('description') };
          })
        : [],
      bottomTabs: requireArray('bottomTabs').map((t, i) => {
        if (!t || typeof t !== 'object') {
          throw new Error(`Designer brief bottomTabs[${i}] 必须是对象`);
        }
        const tab = t as Record<string, unknown>;
        const str = (key: string): string => (typeof tab[key] === 'string' ? tab[key].trim() : '');
        return { targetPageId: str('targetPageId'), label: str('label') };
      }),
      category: requireString('category'),
      displayCategory: requireString('displayCategory'),
      whyArchetype: requireString('whyArchetype'),
      whyHeroMode: requireString('whyHeroMode'),
      diversitySignature: requireString('diversitySignature'),
    };
  }
}
