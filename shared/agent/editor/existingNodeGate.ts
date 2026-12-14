import { CORE_ALIASES } from '../../theme-layout/componentCatalog';
import type { ThemeLayoutDocument, ThemeLayoutNode } from '../types';
import { applyEditorAiEditInstructions, type EditorAiEditInstruction } from './applyEditorInstructions';
import { findNode } from './applyEditorInstructions.helpers';
import { buildNodeResolutionError, type NodeResolutionErrorInfo } from './applyEditorInstructions.resolution';
import { resolveEditorSemanticTarget } from './semanticTargetResolver';

const EXISTING_NODE_OPS = new Set([
  'update_props',
  'delete_node',
  'set_layout',
  'set_frame',
  'move_node',
  'update_interactions',
]);

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function stringField(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function documentRoots(document: ThemeLayoutDocument): ThemeLayoutNode[] {
  const roots: ThemeLayoutNode[] = [];
  const seen = new Set<ThemeLayoutNode>();
  const push = (root: ThemeLayoutNode | undefined) => {
    if (!root || seen.has(root)) {
      return;
    }
    seen.add(root);
    roots.push(root);
  };
  push(document.layout);
  for (const page of document.pages) {
    push(page.layout);
  }
  return roots;
}

export function findNodeInDocument(document: ThemeLayoutDocument, nodeId: string): ThemeLayoutNode | null {
  for (const root of documentRoots(document)) {
    const found = findNode(root, nodeId);
    if (found) {
      return found;
    }
  }
  return null;
}

function candidateRoot(document: ThemeLayoutDocument, pageId: string | undefined): ThemeLayoutNode {
  if (pageId) {
    const page = document.pages.find((item) => item.id === pageId);
    if (page?.layout) {
      return page.layout;
    }
  }
  return document.layout;
}

function identityError(message: string, failedId = ''): NodeResolutionErrorInfo {
  return {
    error: message,
    failedId,
    candidates: [],
    siblingIds: [],
    parentAlias: null,
  };
}

function missingNode(
  document: ThemeLayoutDocument,
  pageId: string | undefined,
  nodeId: string,
): NodeResolutionErrorInfo {
  return buildNodeResolutionError(candidateRoot(document, pageId), nodeId);
}

function requireExisting(
  document: ThemeLayoutDocument,
  pageId: string | undefined,
  nodeId: string | undefined,
  createdPageIds: ReadonlySet<string>,
  createdNodeIds: ReadonlySet<string>,
  createdNodesByPage: ReadonlyMap<string, ReadonlySet<string>>,
): NodeResolutionErrorInfo | null {
  if (!nodeId) {
    return null;
  }
  if (pageId) {
    if (createdNodesByPage.get(pageId)?.has(nodeId)) {
      return null;
    }
    if (createdPageIds.has(pageId)) {
      return identityError(`Node not found: ${nodeId}`, nodeId);
    }
    const page = document.pages.find((item) => item.id === pageId);
    if (page?.layout) {
      return findNode(page.layout, nodeId) ? null : missingNode(document, pageId, nodeId);
    }
    if (pageId !== document.defaultPageId) {
      return identityError(`Page not found: ${pageId}`, nodeId);
    }
  }
  if (createdNodeIds.has(nodeId) && createdNodesByPage.get(document.defaultPageId)?.has(nodeId)) {
    return null;
  }
  return findNode(document.layout, nodeId) ? null : missingNode(document, pageId, nodeId);
}

function referenceIds(record: Record<string, unknown>): string[] {
  const ids: string[] = [];
  if (Array.isArray(record.referenceNodeUpdates)) {
    for (const update of record.referenceNodeUpdates) {
      const item = asRecord(update);
      const referenceNodeId = item ? stringField(item, 'referenceNodeId') : undefined;
      if (referenceNodeId) {
        ids.push(referenceNodeId);
      }
    }
  }
  if (Array.isArray(record.omitReferenceNodeIds)) {
    for (const id of record.omitReferenceNodeIds) {
      if (typeof id === 'string' && id.trim()) {
        ids.push(id.trim());
      }
    }
  }
  if (Array.isArray(record.fields)) {
    for (const field of record.fields) {
      const item = asRecord(field);
      const referenceNodeId = item ? stringField(item, 'referenceNodeId') : undefined;
      if (referenceNodeId) {
        ids.push(referenceNodeId);
      }
    }
  }
  return ids;
}

/**
 * Exact-id gate for edits of nodes that already exist.
 * New insert ids are allowed (and tracked across operations in a batch).
 * A miss returns candidates and must not be applied.
 */
export function firstMissingExistingNode(
  document: ThemeLayoutDocument,
  operations: readonly unknown[],
): NodeResolutionErrorInfo | null {
  const createdPageIds = new Set<string>();
  const createdNodeIds = new Set<string>();
  const createdNodesByPage = new Map<string, Set<string>>();

  const registerCreatedNode = (pageId: string | undefined, nodeId: string | undefined): void => {
    if (!nodeId) {
      return;
    }
    createdNodeIds.add(nodeId);
    const targetPageId = pageId ?? document.defaultPageId;
    if (!targetPageId) {
      return;
    }
    let pageNodes = createdNodesByPage.get(targetPageId);
    if (!pageNodes) {
      pageNodes = new Set<string>();
      createdNodesByPage.set(targetPageId, pageNodes);
    }
    pageNodes.add(nodeId);
  };

  for (const operation of operations) {
    const record = asRecord(operation);
    if (!record) {
      continue;
    }
    const type = stringField(record, 'type') ?? '';
    const pageId = stringField(record, 'pageId');
    const nodeId = stringField(record, 'nodeId');
    const parentId = stringField(record, 'parentId');
    const targetId = stringField(record, 'targetId');
    const semanticTarget = stringField(record, 'semanticTarget') ?? stringField(record, 'target');

    if (EXISTING_NODE_OPS.has(type)) {
      if (!nodeId && !semanticTarget) {
        return identityError(`${type} requires an existing nodeId. Call editor_search_nodes, or pass semanticTarget.`);
      }
      const missing = requireExisting(document, pageId, nodeId, createdPageIds, createdNodeIds, createdNodesByPage);
      if (missing) {
        return missing;
      }
    }

    if (type === 'insert_node') {
      if (!parentId && !semanticTarget) {
        return identityError(
          'insert_node requires an existing parentId. Call editor_search_nodes to find a container.',
        );
      }
      const missingParent = requireExisting(
        document,
        pageId,
        parentId,
        createdPageIds,
        createdNodeIds,
        createdNodesByPage,
      );
      if (missingParent) {
        return missingParent;
      }
    }

    if (type === 'move_node' || type === 'insert_node') {
      const missingTarget = requireExisting(
        document,
        pageId,
        targetId,
        createdPageIds,
        createdNodeIds,
        createdNodesByPage,
      );
      if (missingTarget) {
        return missingTarget;
      }
    }

    if (type === 'move_node') {
      if (!parentId) {
        return identityError('move_node requires an existing parentId.');
      }
      const missingParent = requireExisting(
        document,
        pageId,
        parentId,
        createdPageIds,
        createdNodeIds,
        createdNodesByPage,
      );
      if (missingParent) {
        return missingParent;
      }
    }

    if (type === 'clone_pattern_items') {
      const sourceRootNodeId = stringField(record, 'sourceRootNodeId');
      if (!sourceRootNodeId) {
        return identityError('clone_pattern_items requires an existing sourceRootNodeId.');
      }
      const missingSource = requireExisting(
        document,
        pageId,
        sourceRootNodeId,
        createdPageIds,
        createdNodeIds,
        createdNodesByPage,
      );
      if (missingSource) {
        return missingSource;
      }
      const missingParent = requireExisting(
        document,
        pageId,
        parentId,
        createdPageIds,
        createdNodeIds,
        createdNodesByPage,
      );
      if (missingParent) {
        return missingParent;
      }
    }

    const referenceLookupPageId = stringField(record, 'referencePageId') ?? pageId;
    for (const referenceId of referenceIds(record)) {
      const missingReference = requireExisting(
        document,
        referenceLookupPageId,
        referenceId,
        createdPageIds,
        createdNodeIds,
        createdNodesByPage,
      );
      if (missingReference) {
        return missingReference;
      }
    }

    if ((type === 'create_page' || type === 'create_page_from_reference') && pageId) {
      createdPageIds.add(pageId);
      registerCreatedNode(pageId, stringField(record, 'rootNodeId') ?? `${pageId}-screen`);
    } else if (type === 'insert_node') {
      registerCreatedNode(pageId, nodeId);
    }
  }

  return null;
}

export interface EditorSnapshotCommit {
  document?: ThemeLayoutDocument;
  error?: string;
}

/** Apply accepted operations onto the in-loop document so later tools see the new tree. */
export function commitEditorDocumentSnapshot(
  document: ThemeLayoutDocument,
  operations: readonly unknown[],
): EditorSnapshotCommit {
  const applied = applyEditorAiEditInstructions(document, operations as readonly EditorAiEditInstruction[], {
    resolveSemanticTarget: resolveEditorSemanticTarget,
  });
  if (applied.errors.length > 0) {
    return { error: applied.errors.join('\n') };
  }
  return { document: applied.document };
}

// Resolve once before dry-run and SSE delivery, so the browser and the next
// tool call receive identical IDs even when the model omitted them.
export function compileEditorTargets(
  document: ThemeLayoutDocument,
  operations: readonly unknown[],
  scope: { selectedNodeId?: string; exactId?: string } = {},
) {
  const used = new Set<string>();
  function collect(n: ThemeLayoutNode) {
    used.add(n.id);
    n.children?.forEach(collect);
  }
  document.pages.forEach((p) => collect(p.layout));
  return operations.map((value) => {
    const record = asRecord(value);
    if (!record) {
      throw new Error('Invalid editor operation');
    }
    const op = { ...record };
    const type = stringField(op, 'type') ?? '';
    const pageId = stringField(op, 'pageId') ?? document.defaultPageId;
    const root = document.pages.find((p) => p.id === pageId)?.layout;
    const target = stringField(op, 'semanticTarget') ?? stringField(op, 'target');
    const field = type === 'insert_node' ? 'parentId' : 'nodeId';
    if (target && !stringField(op, field) && (EXISTING_NODE_OPS.has(type) || type === 'insert_node')) {
      const resolved =
        root &&
        resolveEditorSemanticTarget(
          { ...document, layout: root, defaultPageId: pageId },
          target,
          scope.exactId ?? scope.selectedNodeId,
        );
      if (!resolved) {
        throw new Error(
          `Missing or ambiguous target "${target}" on ${pageId}. Use editor_search_nodes then specify an exact ID.`,
        );
      }
      op[field] = resolved.nodeId;
    }
    if (
      scope.exactId &&
      (!EXISTING_NODE_OPS.has(type) || op.nodeId !== scope.exactId || pageId !== document.defaultPageId)
    ) {
      throw new Error('Edit must target the resolved node ' + scope.exactId + ' on ' + document.defaultPageId);
    }
    if (type === 'insert_node') {
      const alias = stringField(op, 'alias');
      if (
        !alias ||
        alias === 'core.screen' ||
        (alias.startsWith('core.') ? !CORE_ALIASES.has(alias) : !document.componentTemplates?.[alias])
      ) {
        throw new Error('Unknown or invalid insert alias: ' + String(alias));
      }
      const base = pageId + '-' + alias.replace(/^core\./, '').replace(/[^\w-]/g, '-');
      let i = 1;
      while (used.has(base + '-' + i)) {
        i++;
      }
      const id = stringField(op, 'nodeId') ?? base + '-' + i;
      if (used.has(id)) {
        throw new Error('Duplicate nodeId: ' + id);
      }
      used.add(id);
      op.nodeId = id;
    }
    return op;
  });
}
