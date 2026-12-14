import type { ThemeLayoutDocument, ThemeLayoutNode } from '../../layout/types';
import { getDefaultPreviewScreenPreset } from '../../renderer';
import {
  applyEditorAiEditInstructions,
  type ApplyEditorAiEditInstructionsOptions,
  type EditorAiEditInstruction,
} from '../services/aiEditInstructions';
import type { LayoutBuilderTheme } from '../types';
import { applyAiEditInstructionsToCanvases } from './useBuilderDocumentState.applyToCanvases';
import {
  createCanvasesFromTheme,
  createCanvasFromTheme,
  needsMultiPageContext,
} from './useBuilderDocumentState.canvasFactory';
import {
  cloneDocument,
  collectLibraryItems,
  CONTAINER_ALIASES,
  createBlankDocument,
  descriptorForAlias,
  type DropIndicatorAxis,
  flattenNodes,
  insertNodeRelativeToTargetInDocument,
  instantiateLibraryItem,
  moveNodeToParentEndInDocument,
  moveNodeWithinParentInDocument,
  moveRootNodeToRowBoundaryInDocument,
  removeNode,
  updateNodeInDocument,
  upsertNode,
} from 'domain/template';
import { type Dispatch, type SetStateAction, useEffect, useMemo, useRef } from 'react';
import { editorDocumentStateActions, useEditorDocumentSnapshot } from 'state/editorDocumentState';

export { applyAiEditInstructionsToCanvases } from './useBuilderDocumentState.applyToCanvases';

export function useBuilderDocumentState(themes: LayoutBuilderTheme[], initialThemeId?: string) {
  const initialTheme = (initialThemeId ? themes.find((t) => t.id === initialThemeId) : undefined) ?? themes[0];
  const initialScreenPreset = getDefaultPreviewScreenPreset(initialTheme.platformCategories);
  const documentSessionKey = `${initialThemeId ?? ''}:${themes.map((theme) => theme.id).join('|')}`;
  const { canvases, activeCanvasId, selectedNodeId, screenPreset } = useEditorDocumentSnapshot(
    documentSessionKey,
    () => {
      const initialCanvases = createCanvasesFromTheme(initialTheme);
      return {
        sessionKey: documentSessionKey,
        canvases: initialCanvases,
        activeCanvasId: initialCanvases[0]?.id ?? '',
        selectedNodeId: null,
        screenPreset: initialScreenPreset,
      };
    },
  );
  const {
    setSnapshot: setDocumentSnapshot,
    setCanvases,
    setSelectedNodeId,
    setScreenPreset,
  } = editorDocumentStateActions;
  const canvasesRef = useRef(canvases);
  const activeCanvasIdRef = useRef(activeCanvasId);

  useEffect(() => {
    canvasesRef.current = canvases;
  }, [canvases]);

  useEffect(() => {
    activeCanvasIdRef.current = activeCanvasId;
  }, [activeCanvasId]);

  const activeCanvas = canvases.find((canvas) => canvas.id === activeCanvasId) ?? canvases[0];
  const activeTheme = themes.find((theme) => theme.id === activeCanvas.themeId) ?? themes[0];

  const currentDocument = activeCanvas.document;
  const flatNodes = flattenNodes(currentDocument.layout);
  const containerNodes = flatNodes.filter(({ node }) => CONTAINER_ALIASES.has(node.alias));
  const selectedNode = selectedNodeId ? (flatNodes.find(({ node }) => node.id === selectedNodeId)?.node ?? null) : null;
  const selectedDescriptor = selectedNode ? descriptorForAlias(currentDocument, selectedNode.alias) : null;
  const selectedContainerId =
    selectedNode && CONTAINER_ALIASES.has(selectedNode.alias) ? selectedNode.id : currentDocument.layout.id;
  const libraryItems = useMemo(() => collectLibraryItems(activeTheme.layoutDocument), [activeTheme.layoutDocument]);

  function setActiveCanvasId(canvasId: string) {
    activeCanvasIdRef.current = canvasId;
    setDocumentSnapshot((current) => ({
      ...current,
      activeCanvasId: canvasId,
      selectedNodeId: null,
    }));
  }

  const setEditorDocument: Dispatch<SetStateAction<ThemeLayoutDocument | null>> = (value) => {
    setCanvases((current) => {
      const activeId = activeCanvasIdRef.current;
      const nextCanvases = current.map((canvas) => {
        if (canvas.id !== activeId) {
          return canvas;
        }

        const nextDocument = typeof value === 'function' ? value(canvas.document) : value;
        return nextDocument
          ? {
              ...canvas,
              document: nextDocument,
            }
          : canvas;
      });
      canvasesRef.current = nextCanvases;
      return nextCanvases;
    });
  };

  function updateNode(nodeId: string, updater: (node: ThemeLayoutNode) => void) {
    setEditorDocument((current) => {
      if (!current) {
        return current;
      }

      return updateNodeInDocument(current, nodeId, updater) ?? current;
    });
  }

  function updateSelectedNodeProp(name: string, value: string | boolean) {
    if (!selectedDescriptor || !selectedNode) {
      return;
    }

    const propDescriptor = selectedDescriptor.props.find((prop) => prop.name === name);
    if (!propDescriptor) {
      return;
    }

    updateNode(selectedNode.id, (node) => {
      const nextProps = { ...(node.props ?? {}) };

      if (propDescriptor.type === 'boolean') {
        nextProps[name] = Boolean(value);
        node.props = nextProps;
        return;
      }

      if (typeof value !== 'string') {
        return;
      }

      if (propDescriptor.type === 'number') {
        nextProps[name] = value === '' ? '' : Number(value);
        node.props = nextProps;
        return;
      }

      if (propDescriptor.type === 'string[]') {
        nextProps[name] = value
          .split(/[,，]/)
          .map((item) => item.trim())
          .filter(Boolean);
        node.props = nextProps;
        return;
      }

      nextProps[name] = value;
      node.props = nextProps;
    });
  }

  function applyAiEditInstructions(
    instructions: readonly EditorAiEditInstruction[],
    options?: ApplyEditorAiEditInstructionsOptions,
  ) {
    const liveCanvases = canvasesRef.current;
    const liveActiveCanvas = liveCanvases.find((canvas) => canvas.id === activeCanvasIdRef.current) ?? liveCanvases[0];
    const liveActiveTheme = themes.find((theme) => theme.id === liveActiveCanvas.themeId) ?? activeTheme;

    const targetsOtherPage = instructions.some(
      (instruction) =>
        'pageId' in instruction &&
        typeof instruction.pageId === 'string' &&
        instruction.pageId.trim().length > 0 &&
        instruction.pageId.trim() !== liveActiveCanvas.document.defaultPageId,
    );

    if (targetsOtherPage || instructions.some(needsMultiPageContext)) {
      const result = applyAiEditInstructionsToCanvases({
        canvases: liveCanvases,
        activeCanvasId: liveActiveCanvas.id,
        activeTheme: liveActiveTheme,
        instructions,
        options,
      });
      if (result.errors.length > 0) {
        return {
          ...result,
          canvases: liveCanvases,
          activeCanvasId: liveActiveCanvas.id,
          document: liveActiveCanvas.document,
          selectedNodeId: undefined,
        };
      }
      canvasesRef.current = result.canvases;
      activeCanvasIdRef.current = result.activeCanvasId;
      setDocumentSnapshot((current) => ({
        ...current,
        canvases: result.canvases,
        activeCanvasId: result.activeCanvasId,
        selectedNodeId: result.selectedNodeId === undefined ? current.selectedNodeId : result.selectedNodeId,
      }));
      return result;
    }

    const result = applyEditorAiEditInstructions(liveActiveCanvas.document, instructions, options);
    if (result.errors.length > 0) {
      return {
        applied: result.applied,
        document: liveActiveCanvas.document,
        errors: result.errors,
      };
    }
    const nextCanvases = liveCanvases.map((canvas) =>
      canvas.id === liveActiveCanvas.id ? { ...canvas, document: result.document } : canvas,
    );
    canvasesRef.current = nextCanvases;
    setDocumentSnapshot((current) => ({
      ...current,
      canvases: nextCanvases,
      selectedNodeId: result.selectedNodeId === undefined ? current.selectedNodeId : result.selectedNodeId,
    }));
    return result;
  }

  function moveNodeWithinParent(nodeId: string, targetId: string, position: 'before' | 'after') {
    setEditorDocument((current) => {
      if (!current) {
        return current;
      }

      return moveNodeWithinParentInDocument(current, nodeId, targetId, position) ?? current;
    });
  }

  function moveNodeToParentEnd(nodeId: string, parentId: string) {
    setEditorDocument((current) => {
      if (!current) {
        return current;
      }

      return moveNodeToParentEndInDocument(current, nodeId, parentId) ?? current;
    });
  }

  function moveRootNodeToRowBoundary(nodeId: string, targetId: string, position: 'before' | 'after') {
    setEditorDocument((current) => {
      if (!current) {
        return current;
      }

      return moveRootNodeToRowBoundaryInDocument(current, nodeId, targetId, position) ?? current;
    });
  }

  function handleDeleteNode(nodeId: string) {
    if (nodeId === currentDocument.layout.id) {
      return;
    }

    setEditorDocument((current) => {
      if (!current) {
        return current;
      }

      const nextDocument = cloneDocument(current);
      removeNode(nextDocument.layout, nodeId);
      return nextDocument;
    });

    if (selectedNodeId === nodeId) {
      setSelectedNodeId(null);
    }
  }

  function addNodeFromAlias(key: string, parentId = currentDocument.layout.id) {
    insertLibraryItem(key, parentId);
  }

  function insertNodeFromAliasRelative(
    key: string,
    parentId: string,
    targetId: string,
    position: 'before' | 'after',
    axis: DropIndicatorAxis,
  ) {
    insertLibraryItem(key, parentId, { targetId, position, axis });
  }

  function insertLibraryItem(
    key: string,
    parentId: string,
    relative?: { targetId: string; position: 'before' | 'after'; axis: DropIndicatorAxis },
  ) {
    const item = libraryItems.find((entry) => entry.key === key);
    if (!item) {
      return;
    }
    const nextNode = instantiateLibraryItem(item, currentDocument.layout, parentId);
    setEditorDocument((current) => {
      if (!current) {
        return current;
      }
      const result =
        relative && nextNode.slot !== 'footer'
          ? insertNodeRelativeToTargetInDocument(
              current,
              parentId,
              nextNode,
              relative.targetId,
              relative.position,
              relative.axis,
            )
          : upsertNode(current, parentId, nextNode);
      return result ?? current;
    });
    setSelectedNodeId(nextNode.id);
  }

  function applyTemplateToActiveCanvas(themeId: string) {
    const nextTheme = themes.find((theme) => theme.id === themeId) ?? themes[0];
    const nextCanvases = createCanvasesFromTheme(nextTheme);
    const defaultPageId = nextTheme.layoutDocument.defaultPageId;
    const defaultCanvas =
      nextCanvases.find((canvas) => canvas.document.defaultPageId === defaultPageId) ?? nextCanvases[0];

    const nextActiveCanvasId = defaultCanvas.id;
    canvasesRef.current = nextCanvases;
    activeCanvasIdRef.current = nextActiveCanvasId;
    setDocumentSnapshot((current) => ({
      ...current,
      canvases: nextCanvases,
      activeCanvasId: nextActiveCanvasId,
      selectedNodeId: null,
      screenPreset: getDefaultPreviewScreenPreset(nextTheme.platformCategories),
    }));
  }

  function createCanvas() {
    const nextCanvas = createCanvasFromTheme(activeTheme, canvases.length, true);
    activeCanvasIdRef.current = nextCanvas.id;
    setDocumentSnapshot((current) => {
      const nextCanvases = [...current.canvases, nextCanvas];
      canvasesRef.current = nextCanvases;
      return {
        ...current,
        canvases: nextCanvases,
        activeCanvasId: nextCanvas.id,
        selectedNodeId: null,
      };
    });
  }

  function clearActiveCanvas() {
    setCanvases((current) => {
      const nextCanvases = current.map((canvas) =>
        canvas.id === activeCanvas.id
          ? {
              ...canvas,
              document: {
                ...createBlankDocument(canvas.document),
                pageName: canvas.name,
              },
            }
          : canvas,
      );
      canvasesRef.current = nextCanvases;
      return nextCanvases;
    });
    setSelectedNodeId(null);
  }

  function updateActiveCanvasName(name: string) {
    setCanvases((current) => {
      const nextCanvases = current.map((canvas) =>
        canvas.id === activeCanvas.id
          ? {
              ...canvas,
              name,
              document: {
                ...canvas.document,
                pageName: name,
              },
            }
          : canvas,
      );
      canvasesRef.current = nextCanvases;
      return nextCanvases;
    });
  }

  return {
    canvases,
    activeCanvas,
    activeCanvasId,
    setActiveCanvasId,
    activeTheme,
    currentDocument,
    setEditorDocument,
    containerNodes,
    selectedNode,
    selectedDescriptor,
    selectedNodeId,
    setSelectedNodeId,
    selectedContainerId,
    libraryItems,
    screenPreset,
    setScreenPreset,
    updateNode,
    updateSelectedNodeProp,
    applyAiEditInstructions,
    moveNodeWithinParent,
    moveNodeToParentEnd,
    moveRootNodeToRowBoundary,
    insertNodeFromAliasRelative,
    handleDeleteNode,
    addNodeFromAlias,
    applyTemplateToActiveCanvas,
    createCanvas,
    clearActiveCanvas,
    updateActiveCanvasName,
  };
}
