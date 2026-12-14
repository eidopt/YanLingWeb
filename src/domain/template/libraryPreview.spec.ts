import { collectLibraryItems, createLibraryPreviewDocument, instantiateLibraryItem } from './libraryPreview';
import { flattenNodes } from './nodeOperations';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import type { ThemeLayoutDocument } from 'ui/layout/types';

const mock = new URL('../../../mock/', import.meta.url);

function readDocument(filename: string) {
  const record = JSON.parse(readFileSync(new URL(filename, mock), 'utf8')) as { layoutDocument: ThemeLayoutDocument };
  return record.layoutDocument;
}

void test('every template page exposes its groups and individual nodes with original content', () => {
  for (const file of readdirSync(mock).filter((name) => name.endsWith('.json'))) {
    const document = readDocument(file);
    const items = collectLibraryItems(document);
    assert.equal(new Set(items.map((item) => item.key)).size, items.length, file);
    for (const page of document.pages) {
      const entries = items.filter((item) => item.pageId === page.id);
      assert.deepEqual(
        entries.map((entry) => entry.node),
        flattenNodes(page.layout)
          .slice(1)
          .map(({ node }) => node),
        file,
      );
      for (const entry of entries) {
        const preview = createLibraryPreviewDocument(document, entry);
        assert.equal(preview.defaultPageId, page.id);
        assert.equal(preview.layout, preview.pages[0].layout);
        assert.deepEqual(preview.layout.props, entry.node.props);
        assert.deepEqual(preview.layout.children, entry.node.children);
      }
    }
  }
});

void test('copies are independent, remap internal actions and retain page navigation', () => {
  const document = readDocument('food-ordering.json');
  const [item] = collectLibraryItems(document);
  const [child] = item.node.children ?? [];
  item.node.interactions = {
    onClick: { type: 'toggleVisibility', targetNodeId: child.id },
    onActionClick: { type: 'navigate', targetPageId: document.pages[1].id },
  };
  const first = instantiateLibraryItem(item, document.layout, document.layout.id);
  const second = instantiateLibraryItem(item, document.layout, 'nested');
  const ids = [item.node, first, second].flatMap((root) => flattenNodes(root).map(({ node }) => node.id));
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(first.interactions?.onClick?.type, 'toggleVisibility');
  assert.equal(first.interactions.onClick.targetNodeId, first.children?.[0].id);
  assert.deepEqual(first.interactions.onActionClick, item.node.interactions.onActionClick);
  assert.equal(first.children?.[0].meta?.slotKey, undefined);
  assert.ok(first.layout.flowRow);
  assert.equal(second.layout.flowRow, undefined);
  assert.notEqual(first.children?.[0].props, second.children?.[0].props);
  assert.deepEqual(second.children?.[0].props, child.props);
});
