import { type CanvasViewIndex, indexPage, type ViewBox } from '../../theme-layout/nodeSemantics';
import { filterPosition, type PositionQuery } from '../../theme-layout/spatialTargets';
import type { ThemeLayoutDocument, ThemeLayoutNode } from '../types';

export interface EditorNodeSearchHit {
  id: string;
  alias: string;
  text: string;
  role: string;
  region: string;
  bounds?: ViewBox;
  row?: number;
  column?: number;
  parentId?: string;
  pageId?: string;
}

export interface EditorNodeSearchInput extends PositionQuery {
  text?: string;
  alias?: string;
  pageId?: string;
  limit?: number;
}

const DEFAULT_LIMIT = 8;

function propText(node: ThemeLayoutNode): string {
  const props = node.props ?? {};
  return [props.text, props.label, props.title, props.placeholder, props.name, props.activeTab]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(' ');
}

function aliasMatches(nodeAlias: string, requested: string): boolean {
  const left = nodeAlias.toLowerCase();
  const right = requested.trim().toLowerCase();
  return left === right || left === `core.${right}` || left.endsWith(`.${right}`);
}

function scoreText(haystack: string, query: string): number {
  if (!query) {
    return 0;
  }
  let score = 0;
  if (haystack.includes(query)) {
    score += 50;
  }
  const compact = query.replace(/\s+/g, '');
  const seen = new Set<string>();
  for (let index = 0; index < compact.length - 1 && seen.size < 4; index += 1) {
    const slice = compact.slice(index, index + 2);
    if (/[^\u4e00-\u9fff]/.test(slice) || seen.has(slice)) {
      continue;
    }
    seen.add(slice);
    if (haystack.includes(slice)) {
      score += 12;
    }
  }
  for (const token of query.split(/[^\p{L}\p{N}]+/u)) {
    if (token.length >= 2 && haystack.includes(token)) {
      score += 8;
    }
  }
  return score;
}

export function searchEditorNodes(
  document: ThemeLayoutDocument,
  input: EditorNodeSearchInput,
  view?: CanvasViewIndex,
): EditorNodeSearchHit[] {
  const text = input.text?.trim().toLowerCase() ?? '';
  const alias = input.alias?.trim() ?? '';
  if (!text && !alias && !input.role && !input.region && !input.side && !input.column && !input.row) {
    return [];
  }
  const pages = input.pageId
    ? document.pages.filter((p) => p.id === input.pageId)
    : [
        { id: document.defaultPageId, layout: document.layout },
        ...document.pages.filter((p) => p.id !== document.defaultPageId),
      ];
  const hits: EditorNodeSearchHit[] = [];
  for (const page of pages) {
    const entries = indexPage(page.layout, page.id, view);
    const scored = new Map<string, number>();
    const candidates = entries.filter((e) => {
      if (e.node.id === input.anchorId) {
        return true;
      }
      if (alias && !aliasMatches(e.node.alias, alias)) {
        return false;
      }
      const score = scoreText(
        [e.node.id, e.node.alias, e.label, e.role, e.region, propText(e.node)].join(' ').toLowerCase(),
        text,
      );
      scored.set(e.node.id, score);
      return !text || score > 0;
    });
    const sorted = filterPosition(candidates, input)
      .filter((e) => e.node.id !== input.anchorId)
      .sort((a, b) => (scored.get(b.node.id) ?? 0) - (scored.get(a.node.id) ?? 0));
    for (const e of sorted) {
      hits.push({
        id: e.node.id,
        alias: e.node.alias,
        text: e.label,
        parentId: e.parentId,
        pageId: page.id,
        role: e.role,
        region: e.region,
        row: e.row,
        column: e.column,
        bounds: e.bounds,
      });
    }
    if (hits.length && !input.pageId) {
      break;
    }
  }
  return hits.slice(0, input.limit ?? DEFAULT_LIMIT);
}
