import type { CanvasViewIndex } from '@shared/theme-layout/nodeSemantics';
import type { ThemeLayoutDocument } from 'ui/layout/types';

// Read once at send time. Coordinates are CSS pixels relative to the phone,
// including current scroll offsets. Never serialize DOM elements or persist geometry.
export function captureCanvasView(document: ThemeLayoutDocument): CanvasViewIndex | undefined {
  if (typeof window === 'undefined') {
    return;
  }
  const frames = window.document.querySelectorAll<HTMLElement>('[data-canvas-root]');
  const frame = Array.from(frames).find((el) => el.dataset.canvasRoot === document.layout.id && el.offsetWidth > 0);
  const screen = frame?.querySelector<HTMLElement>('.app-render-scope');
  if (!screen) {
    return;
  }
  const rect = screen.getBoundingClientRect();
  const scale = rect.width / screen.offsetWidth;
  if (!scale || !Number.isFinite(scale)) {
    return;
  }
  const viewport = screen.querySelector('[data-layout-viewport]');
  const body = viewport?.getBoundingClientRect();
  const nodes: CanvasViewIndex['nodes'] = [];
  for (const el of Array.from(screen.querySelectorAll<HTMLElement>('[data-builder-node-id]')).slice(0, 2000)) {
    const id = el.dataset.builderNodeId,
      alias = el.dataset.builderNodeAlias;
    const r = el.getBoundingClientRect();
    if (!id || !alias || !r.width || !r.height) {
      continue;
    }
    const clip = body && viewport?.contains(el) ? body : rect;
    let left = Math.max(clip.left, r.left),
      right = Math.min(clip.right, r.right),
      top = Math.max(clip.top, r.top),
      bottom = Math.min(clip.bottom, r.bottom);
    for (let parent = el.parentElement; parent && parent !== screen; parent = parent.parentElement) {
      if (!parent.dataset.layoutScroll) {
        continue;
      }
      const pr = parent.getBoundingClientRect();
      left = Math.max(left, pr.left);
      right = Math.min(right, pr.right);
      top = Math.max(top, pr.top);
      bottom = Math.min(bottom, pr.bottom);
    }
    nodes.push({
      id,
      alias,
      bounds: {
        x: Math.round((r.left - rect.left) / scale),
        y: Math.round((r.top - rect.top) / scale),
        width: Math.round(r.width / scale),
        height: Math.round(r.height / scale),
        visible: right > left && bottom > top,
      },
    });
  }
  return nodes.length ? { pageId: document.defaultPageId, rootId: document.layout.id, nodes } : undefined;
}
