import type { ThemeLayoutDocument } from '../../layout/types';
import type { ApplyEditorAiEditInstructionsOptions, EditorAiEditInstruction } from './aiEditInstructions.types';
import { resolveEditorSemanticTarget } from '@shared/agent/browser/editorInstructions';
import { findNode } from 'domain/template';

function getInstructionSemanticTarget(instruction: EditorAiEditInstruction) {
  return typeof instruction.semanticTarget === 'string' && instruction.semanticTarget.trim()
    ? instruction.semanticTarget
    : typeof instruction.target === 'string' && instruction.target.trim()
      ? instruction.target
      : undefined;
}

type ExistingIdField = 'nodeId' | 'parentId' | 'targetId' | 'sourceRootNodeId';

function existingIdFields(instruction: EditorAiEditInstruction): readonly ExistingIdField[] {
  switch (instruction.type) {
    case 'insert_node':
      return ['parentId', 'targetId'];
    case 'clone_pattern_items':
      return ['sourceRootNodeId', 'parentId'];
    case 'move_node':
      return ['nodeId', 'parentId', 'targetId'];
    case 'update_props':
    case 'set_layout':
    case 'set_frame':
    case 'delete_node':
    case 'update_interactions':
      return ['nodeId'];
    default:
      return [];
  }
}

/** An explicit existing-node id that is not an exact match on this page. */
export function explicitUnresolvedNodeId(
  document: ThemeLayoutDocument,
  instruction: EditorAiEditInstruction,
): string | undefined {
  const record = instruction as unknown as Record<string, unknown>;
  for (const field of existingIdFields(instruction)) {
    const nodeId = record[field];
    if (typeof nodeId !== 'string' || !nodeId.trim()) {
      continue;
    }
    if (findNode(document.layout, nodeId)) {
      continue;
    }
    return nodeId;
  }
  return undefined;
}

export function resolveInstructionSemanticTargets(
  document: ThemeLayoutDocument,
  instruction: EditorAiEditInstruction,
  options?: ApplyEditorAiEditInstructionsOptions,
): EditorAiEditInstruction {
  const role = getInstructionSemanticTarget(instruction);
  if (!role) {
    return instruction;
  }
  const target = resolveEditorSemanticTarget(document, role, options?.selectedNodeId)?.nodeId;
  switch (instruction.type) {
    case 'insert_node':
      return { ...instruction, parentId: instruction.parentId ?? target };
    case 'clone_pattern_items':
      return { ...instruction, sourceRootNodeId: instruction.sourceRootNodeId || (target ?? '') };
    case 'update_props':
    case 'set_layout':
    case 'set_frame':
    case 'delete_node':
    case 'move_node':
    case 'update_interactions':
      return { ...instruction, nodeId: instruction.nodeId || (target ?? '') };
    default:
      return instruction;
  }
}
