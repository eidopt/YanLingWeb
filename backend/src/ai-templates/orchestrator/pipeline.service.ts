import { Injectable, Logger } from '@nestjs/common';

import { DesignerAgent } from '../stages/designer.agent';
import { DiversityCriticAgent } from '../stages/diversityCritic.agent';
import { SchemaGeneratorAgent } from '../stages/schemaGenerator.agent';
import { VerifierAgent } from '../stages/verifier.agent';
import type {
  CriticVerdict,
  DesignerOutput,
  ExistingTemplateSummary,
  PipelineExternalResult,
  PipelineFailure,
  PipelineGenerateOptions,
  PipelineResult,
  PipelineStageEventCallback,
  PipelineStageEventPayload,
  PipelineStageRecord,
  SchemaOutput,
  TemplateSeed,
  VerifierVerdict,
} from './pipeline.types';

const MAX_PIPELINE_ATTEMPTS = 3;

interface AccumulatedStages {
  designer: PipelineStageRecord<DesignerOutput>[];
  critic: PipelineStageRecord<CriticVerdict>[];
  schema: PipelineStageRecord<SchemaOutput>[];
  verifier: PipelineStageRecord<VerifierVerdict[]>[];
}

/**
 * 4-Stage 模板生成编排器
 *
 *  Stage 1: Designer       — TemplateSeed → DesignerOutput (设计 brief)
 *  Stage 2: Critic         — brief + 已有摘要 → 通过 / 打回（带建议）
 *  Stage 3: Schema Gen     — brief → ThemeLayoutDocument
 *  Stage 4: Verifier — 合并审查，局部修复后仅复检未通过的视角。
 *
 * 小程序进入页面生成后保留设计方案，验收失败只做有界的局部修复。
 * 其他平台仍可在修复失败后将建议交给 Designer。
 */
@Injectable()
export class TemplatePipelineService {
  private readonly logger = new Logger(TemplatePipelineService.name);

  constructor(
    private readonly designer: DesignerAgent,
    private readonly critic: DiversityCriticAgent,
    private readonly schemaGenerator: SchemaGeneratorAgent,
    private readonly verifier: VerifierAgent,
  ) {}

  async generate(
    seed: TemplateSeed,
    existing: ExistingTemplateSummary[],
    options?: PipelineGenerateOptions,
  ): Promise<PipelineResult> {
    const pipelineStart = Date.now();
    const stages: AccumulatedStages = {
      designer: [],
      critic: [],
      schema: [],
      verifier: [],
    };
    const emitStage = (phase: 'start' | 'end', payload: PipelineStageEventPayload): void => {
      this.safeEmitStage(options?.onStageEvent, phase, payload);
    };
    const ownerUserId = options?.ownerUserId;
    const signal = options?.signal;
    const ensureRunning = (): void => {
      if (signal?.aborted) {
        throw new Error('template generation cancelled');
      }
    };

    let reviseSuggestion: string | undefined;
    let lastError: string | undefined;

    for (let attempt = 1; attempt <= MAX_PIPELINE_ATTEMPTS; attempt++) {
      ensureRunning();
      this.logger.log(`pipeline attempt ${attempt}/${MAX_PIPELINE_ATTEMPTS} for "${seed.prompt}"`);

      // Stage 1: Designer
      emitStage('start', { stage: 'designer', attempt });
      let designerRecord: PipelineStageRecord<DesignerOutput>;
      const designerStart = Date.now();
      try {
        designerRecord = await this.designer.run(
          seed,
          reviseSuggestion,
          attempt,
          ownerUserId,
          existing,
          signal,
        );
      } catch (err) {
        emitStage('end', {
          stage: 'designer',
          attempt,
          durationMs: Date.now() - designerStart,
          status: 'failed',
          error: err instanceof Error ? err.message : String(err),
        });
        throw err;
      }
      emitStage('end', {
        stage: 'designer',
        attempt,
        durationMs: designerRecord.durationMs,
        status: 'ok',
      });
      stages.designer.push(designerRecord);
      const brief = designerRecord.output;
      const miniProgram = (seed.platform ?? brief.platform) === 'mini-program';

      // Stage 2: Diversity Critic
      ensureRunning();
      emitStage('start', { stage: 'critic', attempt });
      let criticRecord: PipelineStageRecord<CriticVerdict>;
      const criticStart = Date.now();
      try {
        criticRecord = await this.critic.run(brief, existing, attempt, ownerUserId, signal);
      } catch (err) {
        emitStage('end', {
          stage: 'critic',
          attempt,
          durationMs: Date.now() - criticStart,
          status: 'failed',
          error: err instanceof Error ? err.message : String(err),
        });
        throw err;
      }
      stages.critic.push(criticRecord);
      if (criticRecord.output.verdict === 'revise') {
        reviseSuggestion = this.buildCriticReviseSuggestion(criticRecord.output);
        lastError = `critic revise: ${reviseSuggestion}`;
        // diversity 是「尽力而为」：前几次 attempt 打回 Designer 重试以优化多样性；
        // 但**最后一次 attempt 即使仍 revise 也放行到 Schema** —— 不让 diversity 把
        // attempts 吃光、导致整条生成彻底失败（产出一个稍欠差异化的模板远胜于没有产出）。
        if (attempt < MAX_PIPELINE_ATTEMPTS) {
          emitStage('end', {
            stage: 'critic',
            attempt,
            durationMs: criticRecord.durationMs,
            status: 'failed',
            error: reviseSuggestion,
          });
          this.logger.warn(`attempt ${attempt} critic revise — retrying`);
          continue;
        }
        this.logger.warn(`attempt ${attempt} critic revise — 末次放行（diversity best-effort）`);
      }
      emitStage('end', {
        stage: 'critic',
        attempt,
        durationMs: criticRecord.durationMs,
        status: 'ok',
      });

      // Stage 3: Schema Generation
      // Same-brief retries capped at MAX_SCHEMA_ATTEMPTS_PER_BRIEF = 2:
      // attempt 2 forwards lastSchemaError to phaseSkeleton/phaseContent before falling back to Designer.
      emitStage('start', { stage: 'schema', attempt });
      const schemaStart = Date.now();
      let schemaRecord: PipelineStageRecord<SchemaOutput> | undefined;
      const MAX_SCHEMA_ATTEMPTS_PER_BRIEF = 2;
      let lastSchemaError: string | undefined;

      for (let schemaAttempt = 1; schemaAttempt <= MAX_SCHEMA_ATTEMPTS_PER_BRIEF; schemaAttempt++) {
        ensureRunning();
        try {
          schemaRecord = await this.schemaGenerator.run(
            brief,
            attempt,
            ownerUserId,
            schemaAttempt > 1 ? lastSchemaError : undefined,
            signal,
          );
          break;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (signal?.aborted || msg === 'template generation cancelled') {
            throw err instanceof Error ? err : new Error(msg);
          }
          lastSchemaError = msg;
          const canRetry = schemaAttempt < MAX_SCHEMA_ATTEMPTS_PER_BRIEF;
          if (canRetry) {
            emitStage('start', { stage: 'schema', attempt, detail: '正在按校验结果调整页面' });
          }
          const retryAction = canRetry
            ? 'retrying with same brief and error hint'
            : 'schema retries exhausted';
          this.logger.warn(
            `attempt ${attempt} schemaGen ${schemaAttempt}/${MAX_SCHEMA_ATTEMPTS_PER_BRIEF}` +
              ` failed (${retryAction}): ${msg}`,
          );
        }
      }

      if (!schemaRecord) {
        emitStage('end', {
          stage: 'schema',
          attempt,
          durationMs: Date.now() - schemaStart,
          status: 'failed',
          error: lastSchemaError,
        });
        if (miniProgram) {
          throw new Error(`页面生成失败：${lastSchemaError}`);
        }
        reviseSuggestion = `Stage 3 schema generation failed: ${lastSchemaError}`;
        lastError = `schema gen throw: ${lastSchemaError}`;
        continue;
      }
      emitStage('end', {
        stage: 'schema',
        attempt,
        durationMs: Date.now() - schemaStart,
        status: 'ok',
      });
      stages.schema.push(schemaRecord);

      // Stage 4: keep the accepted brief and patch the last validated document.
      ensureRunning();
      emitStage('start', { stage: 'verifier', attempt });
      const verifierStart = Date.now();
      const endVerification = (error?: string) =>
        emitStage('end', {
          stage: 'verifier',
          attempt,
          durationMs: Date.now() - verifierStart,
          status: error ? 'failed' : 'ok',
          ...(error ? { error } : {}),
        });
      let current = schemaRecord.output;
      let verdicts: VerifierVerdict[] = [];
      const repairLimit = miniProgram ? 2 : 1;
      const advisoryDiversity = miniProgram || attempt === MAX_PIPELINE_ATTEMPTS;
      try {
        for (let repair = 0; repair <= repairLimit; repair++) {
          ensureRunning();
          const requested =
            repair === 0
              ? undefined
              : verdicts
                  .filter((v) => !v.pass && !(advisoryDiversity && v.lens === 'diversity'))
                  .map((v) => v.lens);
          const record = await this.verifier.run(
            brief,
            current,
            existing,
            attempt,
            ownerUserId,
            requested,
            signal,
          );
          ensureRunning();
          const merged = new Map(verdicts.map((v) => [v.lens, v]));
          for (const verdict of record.output) {
            merged.set(verdict.lens, verdict);
          }
          verdicts = [...merged.values()];
          stages.verifier.push({ ...record, output: verdicts });
          const failed = verdicts.filter((v) => !v.pass);
          if (failed.length > 0) {
            this.logVerifierFailures(attempt, failed, repair ? 'after-repair' : 'initial');
          }
          if (!failed.length || (advisoryDiversity && this.isDiversityOnlyFailure(failed))) {
            endVerification();
            return {
              templateId: brief.templateId,
              document: current.document,
              brief,
              stages,
              totalDurationMs: Date.now() - pipelineStart,
              totalAttempts: attempt,
            };
          }
          const blocking = failed.filter((v) => v.lens !== 'diversity');
          if (!blocking.length || repair >= repairLimit) {
            break;
          }
          emitStage('start', {
            stage: 'verifier',
            attempt,
            detail: `正在局部修复（${repair + 1}/${repairLimit}） · ${this.describeFailure(blocking)}`,
          });
          ensureRunning();
          const patch = await this.schemaGenerator.repairFromVerifierFeedback(
            brief,
            current,
            blocking,
            attempt,
            ownerUserId,
            signal,
          );
          ensureRunning();
          if (!patch) {
            break;
          }
          stages.schema.push(patch);
          current = patch.output;
          emitStage('start', { stage: 'verifier', attempt, detail: '正在复检修复项' });
        }
      } catch (err) {
        endVerification(err instanceof Error ? err.message : String(err));
        throw err;
      }

      const failed = verdicts.filter((v) => !v.pass);
      const reason = this.describeFailure(failed);
      endVerification(reason);
      if (miniProgram) {
        const failure: PipelineFailure = new Error(`小程序质量校验未通过：${reason}`);
        failure.lastSchema = {
          templateId: brief.templateId,
          document: current.document,
          brief,
          stages,
          totalDurationMs: Date.now() - pipelineStart,
          totalAttempts: attempt,
        };
        throw failure;
      }
      reviseSuggestion = this.formatVerifierSummary(failed);
      lastError = `verifier fail: ${reviseSuggestion}`;
    }

    const issue = lastError ?? 'unknown';
    const failure = new Error(
      `Template pipeline exhausted ${MAX_PIPELINE_ATTEMPTS} attempts. Last issue: ${issue}`,
    );
    // 把最后一次 schema attempt 附加到 error 上，让上层 CLI 落盘调试。
    const lastSchema = stages.schema.at(-1);
    const lastDesigner = stages.designer.at(-1);
    if (lastSchema && lastDesigner) {
      (failure as PipelineFailure).lastSchema = {
        templateId: lastSchema.output.templateId,
        document: lastSchema.output.document,
        brief: lastDesigner.output,
        stages,
        totalDurationMs: Date.now() - pipelineStart,
        totalAttempts: MAX_PIPELINE_ATTEMPTS,
      };
    }
    throw failure;
  }

  async generateExternal(
    seed: TemplateSeed,
    existing: ExistingTemplateSummary[],
  ): Promise<PipelineExternalResult> {
    const result = await this.generate(seed, existing);
    return this.toExternalResult(result);
  }

  private toExternalResult(result: PipelineResult): PipelineExternalResult {
    return {
      templateId: result.templateId,
      document: result.document,
      brief: result.brief,
      totalDurationMs: result.totalDurationMs,
    };
  }

  /**
   * PR-B.1: build a `reviseSuggestion` for the next Designer attempt from a
   * Critic revise verdict. If the verdict carries structured `reviseActions`,
   * they are appended as a typed bullet list so the LLM can act on them
   * directly. The original `suggestion` text is kept as the lead line for
   * human readability.
   *
   * Kept as a static (non-instance) method so it can be unit-tested without
   * wiring up the full Nest module.
   */
  static buildCriticReviseSuggestion(verdict: CriticVerdict): string {
    const base =
      verdict.suggestion ??
      `多样性冲突 ${verdict.conflicts.length} 个，换一个 archetype 或 heroMode`;
    if (!verdict.reviseActions || verdict.reviseActions.length === 0) {
      return base;
    }
    const actionLines = verdict.reviseActions.map((action) => {
      switch (action.type) {
        case 'add_section':
          return `- [add_section] 在 ${action.afterRegion} 之后新增 section: ${action.sectionKind}`;
        case 'replace_section':
          return `- [replace_section] 将 ${action.regionKey} 替换为 ${action.newKind}`;
        case 'adjust_layout':
          return `- [adjust_layout] 将 ${action.regionKey} 调整为 ${action.direction}`;
        case 'improve_contrast':
          return `- [improve_contrast] ${action.regionKey}: ${action.suggestion}`;
      }
    });
    return `${base}\n结构化修订动作:\n${actionLines.join('\n')}`;
  }

  private safeEmitStage(
    callback: PipelineStageEventCallback | undefined,
    phase: 'start' | 'end',
    payload: PipelineStageEventPayload,
  ): void {
    if (!callback) {
      return;
    }
    try {
      callback(phase, payload);
    } catch (err) {
      this.logger.warn(`onStageEvent threw: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  private buildCriticReviseSuggestion(verdict: CriticVerdict): string {
    return TemplatePipelineService.buildCriticReviseSuggestion(verdict);
  }

  private isDiversityOnlyFailure(failedLenses: readonly VerifierVerdict[]): boolean {
    return failedLenses.length > 0 && failedLenses.every((v) => v.lens === 'diversity');
  }

  private describeFailure(failed: readonly VerifierVerdict[]): string {
    const verdict = failed.find((v) => v.lens !== 'diversity') ?? failed[0];
    const cause = verdict.failures.find((item) => item.severity === 'error');
    return (
      [cause?.description, verdict.summary].find((text) => text?.trim()) ?? '页面未通过校验'
    ).slice(0, 160);
  }

  private formatVerifierSummary(failedLenses: readonly VerifierVerdict[]): string {
    return failedLenses.map((v) => `[${v.lens}] ${v.summary}`).join(' | ');
  }

  private logVerifierFailures(
    attempt: number,
    failedLenses: readonly VerifierVerdict[],
    phaseLabel = 'initial',
  ): void {
    for (const verdict of failedLenses) {
      const failureDetails = verdict.failures
        .slice(0, 5)
        .map(
          (f) =>
            `${f.rule || 'rule'}(${f.severity})${f.location ? `@${f.location}` : ''}: ${
              f.description
            }`,
        )
        .join('; ');
      this.logger.warn(
        `attempt ${attempt} verifier[${phaseLabel}] [${verdict.lens}] fail: ${verdict.summary}` +
          (failureDetails ? ` | ${failureDetails}` : ''),
      );
    }
  }
}
