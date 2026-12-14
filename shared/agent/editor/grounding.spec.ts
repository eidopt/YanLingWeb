import { indexPage } from '../../theme-layout/nodeSemantics';
import { spatialCandidates } from '../../theme-layout/spatialTargets';
import type { ThemeLayoutDocument } from '../types';
import { applyEditorAiEditInstructions } from './applyEditorInstructions';
import { commitEditorDocumentSnapshot, compileEditorTargets, firstMissingExistingNode } from './existingNodeGate';
import { searchEditorNodes } from './searchEditorNodes';
import { resolveEditorSemanticTarget } from './semanticTargetResolver';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { it } from 'node:test';

function preset(name = 'commerce-market.json'): ThemeLayoutDocument {
  return (JSON.parse(readFileSync('mock/' + name, 'utf8')) as { layoutDocument: ThemeLayoutDocument }).layoutDocument;
}

void it('indexes every preset with stable metadata and a page title', () => {
  const files = readdirSync('mock').filter((name) => name.endsWith('.json'));
  assert.ok(files.length >= 12);
  for (const file of files) {
    const doc = preset(file);
    for (const page of doc.pages) {
      const entries = indexPage(page.layout, page.id);
      assert.ok(
        entries.every((e) => e.node.meta?.aiRole && e.node.meta.slotKey && e.node.meta.regionKey),
        file,
      );
      assert.equal(new Set(entries.map((e) => e.slotKey)).size, entries.length, file);
      assert.ok(resolveEditorSemanticTarget({ ...doc, layout: page.layout, defaultPageId: page.id }, 'page_title'));
    }
  }
});

void it('distinguishes right, named and ambiguous product prices without moving to a similar sibling', () => {
  const doc = preset();
  const right = spatialCandidates(doc, '把右边的商品价格改成红色')?.matches;
  assert.equal(right?.length, 1);
  const target = right[0];
  assert.equal(target.label, '¥21.0');
  assert.equal(spatialCandidates(doc, '把烟台红富士的价格改成红色')?.matches[0].label, '¥15.9');
  assert.equal(spatialCandidates(doc, '改一下商品价格')?.matches.length, 2);
  assert.equal(resolveEditorSemanticTarget(doc, 'product_price'), null);
  assert.equal(resolveEditorSemanticTarget(doc, 'product_price', target.node.id)?.nodeId, target.node.id);
  assert.equal(searchEditorNodes(doc, { role: 'product_price', row: 1, column: 2 })[0].id, target.node.id);
  const scope = { exactId: target.node.id };
  const op = { type: 'update_props', nodeId: target.node.id, props: { text: '¥28' } };
  assert.throws(() => compileEditorTargets(doc, [{ ...op, nodeId: doc.layout.id }], scope));
  const result = commitEditorDocumentSnapshot(doc, compileEditorTargets(doc, [op], scope));
  assert.ok(result.document, result.error);
  assert.deepEqual(
    searchEditorNodes(result.document, { role: 'product_price' }).map((e) => e.text),
    ['¥15.9', '¥28'],
  );
});

void it('uses only current geometry and finds the nearest visible neighbour', () => {
  const doc = preset();
  const prices = searchEditorNodes(doc, { role: 'product_price' });
  const view = {
    rootId: doc.layout.id,
    pageId: doc.defaultPageId,
    nodes: prices.map((p, i) => ({
      id: p.id,
      alias: p.alias,
      bounds: { x: i * 120, y: 30, width: 100, height: 25, visible: true },
    })),
  };
  const input = { role: 'product_price', side: 'right' as const, anchorId: prices[0].id, visibleOnly: true };
  assert.equal(searchEditorNodes(doc, input, view)[0].id, prices[1].id);
  assert.deepEqual(searchEditorNodes(doc, input, { ...view, rootId: 'stale' }), []);
  view.nodes[1].bounds.visible = false;
  assert.deepEqual(searchEditorNodes(doc, input, view), []);
});

void it('rejects bad IDs and parents atomically and assigns reproducible insert IDs', () => {
  const doc = preset();
  const insert = { type: 'insert_node', alias: 'core.text', parentId: doc.layout.id, props: { text: '测试' } };
  const ops = compileEditorTargets(doc, [insert, insert]);
  assert.deepEqual(ops, compileEditorTargets(doc, [insert, insert]));
  assert.notEqual(ops[0].nodeId, ops[1].nodeId);
  assert.throws(() => compileEditorTargets(doc, [{ ...insert, alias: 'core.madeUp' }]));
  assert.throws(() => compileEditorTargets(doc, [{ ...insert, nodeId: doc.layout.id }]));
  assert.ok(firstMissingExistingNode(doc, [{ ...insert, pageId: 'missing' }]));
  assert.ok(commitEditorDocumentSnapshot(doc, [{ ...insert, parentId: 'unknown' }]).error);
  const result = applyEditorAiEditInstructions(doc, [
    { type: 'update_props', nodeId: doc.layout.id, props: { title: '测试' } },
    { type: 'update_props', nodeId: doc.layout.id + '-typo', props: { title: '测试' } },
  ]);
  assert.ok(result.errors.length);
  assert.deepEqual(result.document, doc);
  assert.deepEqual(result.applied, []);
});

void it('resolves relative descriptions against the visible anchor and ignores replacement copy', () => {
  const doc = preset();
  const anchor = searchEditorNodes(doc, { role: 'product_image' })[0];
  const prices = searchEditorNodes(doc, { role: 'product_price' });
  const view = {
    rootId: doc.layout.id,
    pageId: doc.defaultPageId,
    nodes: [anchor, ...prices].map((p, i) => ({
      id: p.id,
      alias: p.alias,
      bounds: { x: 0, y: i * 90, width: 80, height: 50, visible: true },
    })),
  };
  assert.deepEqual(
    spatialCandidates(doc, '把图片下方的价格改成商品名', view)?.matches.map((e) => e.node.id),
    [prices[0].id],
  );
});
