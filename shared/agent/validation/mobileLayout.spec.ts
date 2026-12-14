import { applyEditorAiEditInstructions } from '../editor/applyEditorInstructions';
import { createBlankDocument } from '../fixtures/blankDocument';
import type { ThemeLayoutNode } from '../types';
import { applyMobileDefaults, mobileLayoutIssues } from './mobileLayout';
import assert from 'node:assert/strict';
import test from 'node:test';

function fixture() {
  const document = createBlankDocument();
  const root = document.layout;
  root.props = { title: '测试', surface: 'mini-program', chrome: 'wechat' };
  const row: ThemeLayoutNode = {
    id: 'row',
    alias: 'core.row',
    layout: { mode: 'flow' },
    props: { gap: '18rpx' },
    children: ['one', 'two'].map((id) => ({
      id,
      alias: 'core.text',
      layout: { mode: 'flow', width: '160px' },
      props: { text: '示例', style: { fontSize: '18rpx', color: '#333' } },
    })),
  };
  root.children = [row];
  return { document, root, row };
}

void test('mobile defaults are idempotent and preserve color and explicit zero spacing', () => {
  const { document, row } = fixture();
  applyMobileDefaults(document);
  assert.equal(row.props?.gap, '8px');
  assert.deepEqual(row.children?.[0].props?.style, { fontSize: '12px', lineHeight: 1.5, color: '#333' });
  const before = structuredClone(document);
  applyMobileDefaults(document);
  assert.deepEqual(document, before);
  row.props = { style: { gap: 0 } };
  applyMobileDefaults(document);
  assert.deepEqual(row.props.style, { gap: '0px' });
});

void test('generated rows need to fit a narrow viewport or declare scrolling', () => {
  const { document, root, row } = fixture();
  applyMobileDefaults(document);
  assert.deepEqual(
    mobileLayoutIssues(root, 'root', true).map((x) => x.code),
    ['mobile_row'],
  );
  assert.deepEqual(mobileLayoutIssues(root, 'root', false), []);
  row.layout.scroll = 'x';
  assert.deepEqual(mobileLayoutIssues(root, 'root', true), []);
  row.layout.scroll = 'y';
  assert.equal(mobileLayoutIssues(root, 'root', true)[0].code, 'mobile_scroll');
});

void test('a pinned node must be a direct body child and unique for its placement', () => {
  const { root, row } = fixture();
  row.layout.pin = 'sticky';
  root.children?.push({ ...row, id: 'duplicate', children: [] });
  assert.equal(mobileLayoutIssues(root, 'root', false)[0].code, 'mobile_duplicate_pin');
  assert.ok(row.children);
  row.children[0].layout.pin = 'floating';
  assert.equal(mobileLayoutIssues(root, 'root', false)[0].code, 'mobile_pin');
});

void test('web layouts keep their original sizes', () => {
  const { document, root } = fixture();
  root.props = { surface: 'web', chrome: 'none' };
  const before = structuredClone(document);
  applyMobileDefaults(document);
  assert.deepEqual(document, before);
  assert.deepEqual(mobileLayoutIssues(root, 'root', true), []);
});

void test('AI edits keep existing styles and apply defaults only to inserted mobile nodes', () => {
  const { document } = fixture();
  const result = applyEditorAiEditInstructions(document, [
    { type: 'set_layout', nodeId: 'row', layout: { scroll: 'x', pin: 'sticky' } },
    { type: 'update_props', nodeId: 'one', props: { style: { color: '#123' } } },
    { type: 'insert_node', nodeId: 'action', alias: 'core.button', props: { label: '继续' }, parentId: 'home-screen' },
  ]);
  assert.deepEqual(result.errors, []);
  const row = result.document.layout.children?.find((n) => n.id === 'row');
  assert.equal(row?.layout.pin, 'sticky');
  assert.equal(row.layout.scroll, 'x');
  assert.deepEqual(row.children?.[0].props?.style, { color: '#123', fontSize: '18rpx' });
  const action = result.document.layout.children?.find((n) => n.id === 'action');
  assert.deepEqual(action?.props?.style, { minHeight: '44px' });
});

void test('a new overflow rolls back without blocking unrelated edits on legacy pages', () => {
  const { document, row } = fixture();
  const rename = applyEditorAiEditInstructions(document, [
    { type: 'update_props', nodeId: 'one', props: { text: '新标题' } },
  ]);
  assert.deepEqual(rename.errors, []);
  row.layout.scroll = 'x';
  const result = applyEditorAiEditInstructions(document, [
    { type: 'set_layout', nodeId: 'row', layout: { scroll: 'none' } },
  ]);
  assert.equal(result.rollbackReason, 'validation');
  assert.match(result.errors.join(' '), /同行宽度/);
  assert.equal(result.document.layout.children?.[0].layout.scroll, 'x');
});
