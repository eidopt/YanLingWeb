import type { ThemeLayoutDocument, ThemeLayoutNode } from '../types';
import type { ApplyEditorAiEditInstructionsOptions } from './applyEditorInstructions.helpers';
import { findNode, findParentId } from './applyEditorInstructions.helpers';

export interface NodeResolutionCandidate {
  nodeId: string;
  alias: string;
  summary: string;
  score: number;
  matchReason: string;
}

export interface NodeResolutionErrorInfo {
  error: string;
  failedId: string;
  candidates: NodeResolutionCandidate[];
  siblingIds: string[];
  parentAlias: string | null;
}

const GENERIC_NODE_ID_TOKENS = new Set([
  'body',
  'canvas',
  'component',
  'container',
  'content',
  'core',
  'group',
  'item',
  'layout',
  'main',
  'node',
  'page',
  'root',
  'screen',
  'section',
  'wrapper',
]);

function collectNodeIds(node: ThemeLayoutNode, output: string[] = []): string[] {
  output.push(node.id);
  node.children?.forEach((child) => collectNodeIds(child, output));
  return output;
}

function normalizeNodeId(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9一-鿿]+/g, '');
}

function nodeIdTokens(value: string): string[] {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .split(/[^a-z0-9一-鿿]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !GENERIC_NODE_ID_TOKENS.has(token));
}

function commonPrefixRatio(left: string, right: string): number {
  const max = Math.min(left.length, right.length);
  let index = 0;
  while (index < max && left[index] === right[index]) {
    index += 1;
  }
  return max > 0 ? index / max : 0;
}

function scoreNodeIdMatch(requestedId: string, existingId: string): number {
  const requested = normalizeNodeId(requestedId);
  const existing = normalizeNodeId(existingId);
  if (!requested || !existing) {
    return 0;
  }
  if (requested === existing) {
    return 1;
  }
  if (requested.length >= 4 && existing.length >= 4 && (requested.includes(existing) || existing.includes(requested))) {
    return 0.92;
  }

  const requestedTokens = nodeIdTokens(requestedId);
  const existingTokens = nodeIdTokens(existingId);
  if (!requestedTokens.length || !existingTokens.length) {
    return commonPrefixRatio(requested, existing) >= 0.7 ? 0.65 : 0;
  }

  const existingTokenSet = new Set(existingTokens);
  const overlap = requestedTokens.filter((token) => existingTokenSet.has(token)).length;
  if (overlap === 0) {
    return commonPrefixRatio(requested, existing) >= 0.7 ? 0.65 : 0;
  }

  const union = new Set([...requestedTokens, ...existingTokens]).size;
  const containment = overlap / requestedTokens.length;
  const jaccard = overlap / union;
  return Math.max(jaccard, containment * 0.9);
}

function summarizeNodeForError(node: ThemeLayoutNode): string {
  const entries = Object.entries(node.props ?? {})
    .filter(([_, v]) => typeof v === 'string' || typeof v === 'number')
    .map(([k, v]) => `${k}=${String(v).slice(0, 40)}`)
    .slice(0, 3);
  return entries.length > 0 ? entries.join(', ') : 'no text props';
}

export function buildNodeResolutionError(root: ThemeLayoutNode, requestedId: string): NodeResolutionErrorInfo {
  const allIds = collectNodeIds(root);

  const scoredCandidates = allIds
    .map((nodeId) => {
      const node = findNode(root, nodeId);
      return {
        nodeId,
        alias: node?.alias ?? 'unknown',
        summary: node ? summarizeNodeForError(node) : '',
        score: scoreNodeIdMatch(requestedId, nodeId),
        matchReason: '',
      };
    })
    .sort((a, b) => b.score - a.score);

  const candidates: NodeResolutionCandidate[] = [];
  for (const item of scoredCandidates) {
    if (item.score <= 0) {
      break;
    }
    let matchReason = 'no match';
    if (item.score >= 0.92) {
      matchReason = 'substring match';
    } else if (item.score >= 0.65) {
      matchReason = 'token overlap';
    } else if (item.score > 0) {
      matchReason = 'partial prefix match';
    }
    candidates.push({ ...item, matchReason });
    if (candidates.length >= 5) {
      break;
    }
  }

  const parentInfo = findParentAndSiblings(root, requestedId);

  return {
    error: `Node not found: ${requestedId}. See candidates below for possible matches.`,
    failedId: requestedId,
    candidates,
    siblingIds: parentInfo.siblingIds,
    parentAlias: parentInfo.parentAlias,
  };
}

function findParentAndSiblings(
  root: ThemeLayoutNode,
  targetId: string,
): { siblingIds: string[]; parentAlias: string | null } {
  const parentId = findParentId(root, targetId);
  if (!parentId) {
    return { siblingIds: [], parentAlias: null };
  }
  const parent = findNode(root, parentId);
  if (!parent?.children?.length) {
    return { siblingIds: [], parentAlias: parent?.alias ?? null };
  }
  const siblingIds = parent.children
    .filter((child) => child.id !== targetId)
    .map((child) => child.id)
    .slice(0, 10);
  return { siblingIds, parentAlias: parent.alias };
}

export interface ResolveNodeIdMultiStrategyInput {
  root: ThemeLayoutNode;
  document: ThemeLayoutDocument;
  instruction: { semanticTarget?: string; target?: string };
  requestedId?: string;
  selectedNodeId?: string | null;
  alias?: string;
  parentId?: string;
  resolveSemanticTarget?: ApplyEditorAiEditInstructionsOptions['resolveSemanticTarget'];
}

export interface ResolveNodeIdMultiStrategyResult {
  resolvedId: string | null;
  strategy: 'exact' | 'semantic_role' | 'failed';
  node?: ThemeLayoutNode;
  error?: NodeResolutionErrorInfo;
}

export function multiStrategyResolveNodeId(input: ResolveNodeIdMultiStrategyInput): ResolveNodeIdMultiStrategyResult {
  const { root, document, instruction, requestedId, selectedNodeId, resolveSemanticTarget } = input;
  const role = instruction.semanticTarget ?? instruction.target;
  const pageId = document.pages.find((p) => p.layout === root)?.id ?? document.defaultPageId;
  const id =
    requestedId ??
    (role &&
      resolveSemanticTarget?.({ ...document, defaultPageId: pageId, layout: root }, role, selectedNodeId)?.nodeId);
  const node = id ? findNode(root, id) : null;
  if (node) {
    return { node, resolvedId: node.id, strategy: requestedId ? 'exact' : 'semantic_role' };
  }
  // Similarities are diagnostic suggestions only. Never execute against them.
  return { resolvedId: null, strategy: 'failed', error: buildNodeResolutionError(root, requestedId ?? role ?? '') };
}
