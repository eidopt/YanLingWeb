import type { ThemeLayoutDocument } from '../../layout/types';
import { applyOneInstruction } from './aiEditInstructions.apply';
import { aiEditInstructionsContent as c } from './aiEditInstructions.content';
import { explicitUnresolvedNodeId, resolveInstructionSemanticTargets } from './aiEditInstructions.resolve';
import type {
  ApplyEditorAiEditInstructionsOptions,
  ApplyEditorAiEditInstructionsResult,
  EditorAiEditInstruction,
} from './aiEditInstructions.types';
import { newMobileLayoutIssues } from '@shared/agent/browser/editorInstructions';
import { cloneDocument } from 'domain/template';

export type {
  ApplyEditorAiEditInstructionsOptions,
  ApplyEditorAiEditInstructionsResult,
  EditorAiEditInstruction,
} from './aiEditInstructions.types';

export function applyEditorAiEditInstructions(
  document: ThemeLayoutDocument,
  instructions: readonly EditorAiEditInstruction[],
  options?: ApplyEditorAiEditInstructionsOptions,
): ApplyEditorAiEditInstructionsResult {
  let currentDocument = cloneDocument(document);
  const applied: string[] = [];
  const errors: string[] = [];
  let selectedNodeId: string | null | undefined;
  let aborted = false;

  instructions.forEach((instruction, index) => {
    if (aborted) {
      return;
    }

    const unresolvedNodeId = explicitUnresolvedNodeId(currentDocument, instruction);
    if (unresolvedNodeId) {
      errors.push(c.instructionFailed(index, c.missingNode(unresolvedNodeId)));
      aborted = true;
      return;
    }
    const semanticResolvedInstruction = resolveInstructionSemanticTargets(currentDocument, instruction, options);
    const result = applyOneInstruction(currentDocument, semanticResolvedInstruction);
    currentDocument = result.document;
    if (result.error) {
      errors.push(c.instructionFailed(index, result.error));
      aborted = true;
      return;
    }

    if (result.message) {
      applied.push(result.message);
    }
    if (result.selectedNodeId !== undefined) {
      selectedNodeId = result.selectedNodeId;
    }
  });

  if (errors.length) {
    return { applied: [], document, errors };
  }
  if (!errors.length) {
    const issues = newMobileLayoutIssues(document.layout, currentDocument.layout);
    if (issues.length) {
      return { applied: [], document, errors: issues.map((item) => item.message) };
    }
  }

  return {
    applied,
    document: currentDocument,
    errors,
    selectedNodeId,
  };
}
