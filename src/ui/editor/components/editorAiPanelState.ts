import type { ThemeLayoutDocument } from '../../layout/types';
import { type EditorUndoSnapshot, EditorUndoStack } from '@shared/agent/contracts/editorUndoStack';

const STORAGE_KEY = 'editor-ai-panel-state/v1';

interface PersistedState {
  document?: ThemeLayoutDocument | null;
  stack?: { maxSize?: number; entries?: EditorUndoSnapshot[] };
}

export class EditorAiPanelState {
  private stack: EditorUndoStack;
  private document: ThemeLayoutDocument | null = null;
  private templateId: string | null = null;

  constructor() {
    this.stack = new EditorUndoStack();
    this.loadFromStorage();
  }

  bindTemplate(templateId: string): void {
    const normalized = templateId.trim();
    if (!normalized || normalized === this.templateId) {
      return;
    }
    this.templateId = normalized;
    this.stack = new EditorUndoStack();
    this.document = null;
    this.loadFromStorage();
  }

  private storageKey(): string {
    return this.templateId ? `${STORAGE_KEY}:${this.templateId}` : STORAGE_KEY;
  }

  pushSnapshot(snapshot: EditorUndoSnapshot, currentDocument: ThemeLayoutDocument): void {
    this.stack.push(snapshot);
    this.document = structuredClone(currentDocument);
    this.saveToStorage();
  }

  pop(): EditorUndoSnapshot | null {
    const popped = this.stack.pop();
    if (popped) {
      // Mirror the canvas state to the snapshot we just restored, so the
      // (stack, currentDocument) pair stays consistent across persistence.
      this.document = structuredClone(popped.document);
      this.saveToStorage();
    }
    return popped;
  }

  peek(): EditorUndoSnapshot | null {
    return this.stack.peek();
  }

  get size(): number {
    return this.stack.size;
  }

  get currentDocument(): ThemeLayoutDocument | null {
    return this.document;
  }

  clear(): void {
    this.stack.clear();
    this.document = null;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(this.storageKey());
      } catch {
        // ignore quota / privacy errors
      }
    }
  }

  private loadFromStorage(): void {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      const raw = window.localStorage.getItem(this.storageKey());
      if (!raw) {
        return;
      }
      const parsed: PersistedState = JSON.parse(raw) as PersistedState;
      if (parsed.stack) {
        this.stack = EditorUndoStack.fromJSON(parsed.stack);
      }
      if (parsed.document !== undefined && parsed.document !== null) {
        this.document = parsed.document;
      }
    } catch {
      // corrupt JSON — discard
    }
  }

  private saveToStorage(): void {
    if (typeof window === 'undefined') {
      return;
    }
    try {
      const data: PersistedState = {
        document: this.document,
        stack: this.stack.toJSON(),
      };
      window.localStorage.setItem(this.storageKey(), JSON.stringify(data));
    } catch {
      // quota exceeded — non-fatal
    }
  }
}
