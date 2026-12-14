import { Inject, Injectable, Logger, Optional } from '@nestjs/common';

import {
  AI_TEMPLATE_PIPELINE_PROVIDER,
  type AiTemplatePipelineProvider,
} from '../../ai/pipelineProvider.port';
import type {
  CriticVerdict,
  DesignerOutput,
  DiversityConflict,
  ExistingTemplateSummary,
  PipelineStageRecord,
  ReviseAction,
} from '../orchestrator/pipeline.types';

/**
 * PR-B.1: per-variant type guards for `ReviseAction`. Each entry says which
 * fields are required given the `type` discriminator. Anything missing or
 * wrong is dropped silently — malformed LLM output should not abort the
 * stage. Surviving actions are forwarded to the pipeline.
 */
const REVISE_ACTION_RULES: Record<ReviseAction['type'], readonly string[]> = {
  add_section: ['afterRegion', 'sectionKind'],
  replace_section: ['regionKey', 'newKind'],
  adjust_layout: ['regionKey', 'direction'],
  improve_contrast: ['regionKey', 'suggestion'],
};
const VALID_REVISE_TYPES = new Set<ReviseAction['type']>(
  Object.keys(REVISE_ACTION_RULES) as ReviseAction['type'][],
);
const VALID_REVISE_DIRECTIONS = new Set<
  NonNullable<Extract<ReviseAction, { direction: string }>['direction']>
>(['row', 'column']);

export const ALL_ARCHETYPES = ['fresh', 'immersive', 'editorial', 'vibrant', 'dark-pro'] as const;
export const ALL_HERO_MODES = [
  'date-strip',
  'function-grid',
  'cover-story',
  'metric-dashboard',
  'story-ring',
  'dual-column',
  'timer-banner',
  'search-filter',
] as const;

const HUE_PROXIMITY_DEGREES = 25;
const MIN_CHROMATIC_SATURATION = 0.12;
const SIGNATURE_SIMILARITY_THRESHOLD = 0.75;

function parseHexHue(hexColor: string | undefined): number | null {
  if (!hexColor) {
    return null;
  }
  const trimmed = hexColor.trim();
  if (!trimmed.startsWith('#')) {
    return null;
  }
  const raw = trimmed.slice(1);
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : raw.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(full)) {
    return null;
  }
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta === 0) {
    return null;
  }
  const lightness = (max + min) / 2;
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  if (saturation < MIN_CHROMATIC_SATURATION) {
    return null;
  }
  let hue = 0;
  if (max === r) {
    hue = ((g - b) / delta) % 6;
  } else if (max === g) {
    hue = (b - r) / delta + 2;
  } else {
    hue = (r - g) / delta + 4;
  }
  const degrees = Math.round(hue * 60);
  return degrees < 0 ? degrees + 360 : degrees;
}

function circularHueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

function tokenizeSignature(text: string): Set<string> {
  const normalized = text.trim().toLowerCase();
  const tokens = new Set<string>();
  for (const part of normalized.split(/[\s,.;:!?/\\|()[\]{}"'`+_-]+/)) {
    if (part.length >= 2) {
      tokens.add(part);
    }
  }
  const cjkRuns = normalized.match(/[\u4e00-\u9fff]{2,}/g) ?? [];
  for (const run of cjkRuns) {
    for (let i = 0; i < run.length - 1; i += 1) {
      tokens.add(run.slice(i, i + 2));
    }
  }
  return tokens;
}

function jaccardSimilarity(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) {
    return 0;
  }
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) {
      intersection += 1;
    }
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Stage 2 — Diversity Critic (零成本纯程序化关卡)
 *
 * 在 Stage 1 Designer 产出的 brief 阶段直接用确定性规则检查：
 *  1. archetype / heroMode 饱和度配额
 *  2. componentTemplate alias 冲突
 *  3. 主色相 HSL 角度聚集冲突
 *  4. diversitySignature 词法 / 2-gram 相似度冲突
 *
 * 零 LLM token 消耗，亚毫秒完成；生成后的深层视觉/结构差异化由 Stage 4 Verifier(diversity) 把关。
 */
@Injectable()
export class DiversityCriticAgent {
  private readonly logger = new Logger(DiversityCriticAgent.name);

  constructor(
    @Optional()
    @Inject(AI_TEMPLATE_PIPELINE_PROVIDER)
    private readonly _aiProvider?: AiTemplatePipelineProvider,
  ) {}

  run(
    candidate: DesignerOutput,
    existing: ExistingTemplateSummary[],
    attempt: number,
    _ownerUserId?: string,
    _signal?: AbortSignal,
  ): Promise<PipelineStageRecord<CriticVerdict>> {
    const start = Date.now();
    this.logger.debug(
      `critic attempt=${attempt} candidate=${candidate.templateId}` +
        ` existing=${existing.length}`,
    );

    const conflicts = this.findConflicts(candidate, existing);
    const verdict: CriticVerdict =
      conflicts.length > 0
        ? {
            verdict: 'revise',
            conflicts,
            suggestion: this.buildSuggestion(candidate, existing),
          }
        : { verdict: 'pass', conflicts: [] };

    return Promise.resolve({
      attempt,
      durationMs: Date.now() - start,
      inputTokens: 0,
      outputTokens: 0,
      cacheHitTokens: 0,
      output: verdict,
    });
  }

  private findConflicts(
    candidate: DesignerOutput,
    existing: ExistingTemplateSummary[],
  ): DiversityConflict[] {
    const conflicts: DiversityConflict[] = [];
    const existingInCategory = existing.filter(
      (e) => e.displayCategory === candidate.displayCategory,
    );

    const archUsageCounts = ALL_ARCHETYPES.map(
      (arch) => existingInCategory.filter((e) => e.archetype === arch).length,
    );
    const minArchUsage = Math.min(...archUsageCounts);
    const sameArchetype = existingInCategory.filter((e) => e.archetype === candidate.archetype);
    if (sameArchetype.length >= Math.max(2, minArchUsage + 1)) {
      for (const e of sameArchetype) {
        conflicts.push({
          templateId: e.templateId,
          dimension: 'archetype',
          description:
            `同 archetype "${candidate.archetype}"` +
            ` 在 displayCategory "${candidate.displayCategory}"` +
            ` 下已有 ${sameArchetype.length} 个`,
        });
      }
    }

    const heroUsageCounts = ALL_HERO_MODES.map(
      (mode) => existingInCategory.filter((e) => e.heroMode === mode).length,
    );
    const minHeroUsage = Math.min(...heroUsageCounts);
    const sameHero = existingInCategory.filter((e) => e.heroMode === candidate.heroMode);
    if (sameHero.length >= Math.max(1, minHeroUsage + 1)) {
      for (const e of sameHero) {
        conflicts.push({
          templateId: e.templateId,
          dimension: 'heroMode',
          description:
            `同 heroMode "${candidate.heroMode}"` +
            ` 在 displayCategory "${candidate.displayCategory}"` +
            ` 下已被 ${e.templateId} 使用`,
        });
      }
    }

    const candidateAliases = new Set(candidate.componentTemplatesDraft.map((c) => c.alias));
    for (const e of existing) {
      for (const alias of e.componentTemplateAliases) {
        if (candidateAliases.has(alias)) {
          conflicts.push({
            templateId: e.templateId,
            dimension: 'componentTemplate',
            description: `componentTemplate alias "${alias}" 已被 ${e.templateId} 使用`,
          });
        }
      }
    }

    const candidateHue = parseHexHue(
      candidate.cssVars['--color-primary'] ?? candidate.cssVars['--accent'],
    );
    if (candidateHue !== null && existingInCategory.length >= 2) {
      const hueEntries = existingInCategory
        .map((e) => ({ item: e, hue: parseHexHue(e.primaryHue) }))
        .filter(
          (entry): entry is { item: ExistingTemplateSummary; hue: number } => entry.hue !== null,
        );
      const distinctHueBuckets = new Set(hueEntries.map((entry) => Math.floor(entry.hue / 30)));
      const nearbyHue = hueEntries.filter(
        (entry) => circularHueDistance(candidateHue, entry.hue) <= HUE_PROXIMITY_DEGREES,
      );
      if (nearbyHue.length >= 2 && distinctHueBuckets.size >= 2) {
        for (const entry of nearbyHue) {
          conflicts.push({
            templateId: entry.item.templateId,
            dimension: 'color-hue',
            description:
              `主色相(${candidateHue}°) 与 ${entry.item.templateId}(${entry.hue}°) 接近` +
              `且同品类已聚集 ${nearbyHue.length} 个相近色系`,
          });
        }
      }
    }

    const candidateTokens = tokenizeSignature(candidate.diversitySignature);
    if (candidateTokens.size >= 3) {
      for (const e of existingInCategory) {
        const existingTokens = tokenizeSignature(e.diversitySignature);
        const similarity = jaccardSimilarity(candidateTokens, existingTokens);
        if (similarity >= SIGNATURE_SIMILARITY_THRESHOLD) {
          conflicts.push({
            templateId: e.templateId,
            dimension: 'signature',
            description:
              `diversitySignature 与 ${e.templateId} 高度雷同 ` +
              `(similarity=${similarity.toFixed(2)})`,
          });
        }
      }
    }

    return conflicts;
  }

  private buildSuggestion(candidate: DesignerOutput, existing: ExistingTemplateSummary[]): string {
    const existingInCategory = existing.filter(
      (e) => e.displayCategory === candidate.displayCategory,
    );
    const minHeroCount = Math.min(
      ...ALL_HERO_MODES.map(
        (mode) => existingInCategory.filter((e) => e.heroMode === mode).length,
      ),
    );
    const recommendedHeroes = ALL_HERO_MODES.filter(
      (mode) => existingInCategory.filter((e) => e.heroMode === mode).length === minHeroCount,
    );
    const minArchCount = Math.min(
      ...ALL_ARCHETYPES.map(
        (arch) => existingInCategory.filter((e) => e.archetype === arch).length,
      ),
    );
    const archQuota = Math.max(2, minArchCount + 1);
    const recommendedArchs = ALL_ARCHETYPES.filter(
      (arch) => existingInCategory.filter((e) => e.archetype === arch).length < archQuota,
    );
    const digest = existingInCategory
      .map((e) => `${e.templateId}(${e.archetype}/${e.heroMode})`)
      .join(', ');
    return (
      `推荐改用 archetype=[${recommendedArchs.join('/')}] 与 ` +
      `heroMode=[${recommendedHeroes.join('/')}]；` +
      `当前 displayCategory "${candidate.displayCategory}" 下已有: ${digest}`
    );
  }
}

/**
 * PR-B.1: validate each ReviseAction by its `type` discriminator. Malformed
 * entries are dropped (reported via `onDropped` for debug) so a single bad
 * row cannot break the whole verdict. Returns the surviving list in input
 * order. Empty input or all-malformed returns [].
 *
 * Exported for unit testing without instantiating the Nest-injected agent.
 */
export function parseReviseActions(
  raw: unknown,
  onDropped?: (message: string) => void,
): ReviseAction[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [];
  }
  const kept: ReviseAction[] = [];
  let dropped = 0;
  raw.forEach((entry) => {
    if (!entry || typeof entry !== 'object') {
      dropped += 1;
      return;
    }
    const item = entry as Record<string, unknown>;
    const type = item.type;
    if (typeof type !== 'string' || !VALID_REVISE_TYPES.has(type as ReviseAction['type'])) {
      dropped += 1;
      return;
    }
    const required = REVISE_ACTION_RULES[type as ReviseAction['type']];
    const fields: Record<string, string> = {};
    let valid = true;
    for (const field of required) {
      const v = item[field];
      if (typeof v !== 'string' || v.length === 0) {
        valid = false;
        break;
      }
      fields[field] = v;
    }
    if (!valid) {
      dropped += 1;
      return;
    }
    // Per-type semantic checks
    const direction = fields.direction as 'row' | 'column';
    if (type === 'adjust_layout' && !VALID_REVISE_DIRECTIONS.has(direction)) {
      dropped += 1;
      return;
    }
    const action = { type: type as ReviseAction['type'], ...fields } as ReviseAction;
    kept.push(action);
  });
  if (dropped > 0) {
    onDropped?.(`parseReviseActions: dropped ${dropped} malformed action(s) of ${raw.length}`);
  }
  return kept;
}
