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

void test('new mobile pages keep a single header and do not strip functional navigation', () => {
  const { document, root } = fixture();
  const navbar: ThemeLayoutNode = {
    id: 'bar',
    alias: 'core.navbar',
    layout: { mode: 'flow' },
    props: { title: '测试' },
  };
  const panel: ThemeLayoutNode = {
    id: 'panel',
    alias: 'core.panel',
    layout: { mode: 'flow' },
    props: { title: '课程详情' },
    children: [
      { id: 'title', alias: 'core.text', layout: { mode: 'flow' }, props: { text: '课程详情', variant: 'heading' } },
    ],
  };
  root.children = [navbar, panel];
  applyMobileDefaults(document);
  assert.deepEqual(
    root.children.map((child) => child.id),
    ['panel'],
  );
  assert.equal(panel.props?.title, undefined);
  assert.equal(panel.children?.[0].props?.text, '课程详情');
  navbar.props = { title: '切换门店', subtitle: '选择上课地点' };
  root.children.unshift(navbar);
  applyMobileDefaults(document);
  assert.equal(root.children[0].id, 'bar');
});

void test('generated multi-column cards stack prices above actions, preserving scroll rows', () => {
  const { document, root, row } = fixture();
  row.children = [
    { id: 'price', alias: 'core.text', layout: { mode: 'flow' }, props: { variant: 'price', text: '¥1298 起' } },
    { id: 'buy', alias: 'core.button', layout: { mode: 'flow' }, props: { label: '立即预约' } },
  ];
  const scrollRow = structuredClone(row);
  scrollRow.layout.scroll = 'x';
  root.children = [
    {
      id: 'grid',
      alias: 'core.grid',
      layout: { mode: 'grid' },
      props: { columns: 2 },
      children: [{ id: 'card', alias: 'core.panel', layout: { mode: 'flow' }, children: [row, scrollRow] }],
    },
  ];
  applyMobileDefaults(document);
  assert.equal((row.props?.style as Record<string, unknown>).flexDirection, 'column');
  assert.equal(scrollRow.props?.style, undefined);
  const once = structuredClone(document);
  applyMobileDefaults(document);
  assert.deepEqual(document, once);
});

void test('prices and buttons in a list item use distinct lines', () => {
  const { document, root } = fixture();
  const item: ThemeLayoutNode = {
    id: 'item',
    alias: 'core.list-item',
    layout: { mode: 'flow' },
    children: [
      { id: 'price', alias: 'core.text', layout: { mode: 'flow' }, props: { text: '¥80起' } },
      { id: 'reserve', alias: 'core.button', layout: { mode: 'flow' }, props: { label: '预约' } },
    ],
  };
  root.children = [item];
  applyMobileDefaults(document);
  assert.equal((item.children?.[0].props?.style as Record<string, unknown>).display, 'block');
  assert.equal((item.children?.[1].props?.style as Record<string, unknown>).marginTop, '8px');
});

void test('footer navigation wins over generated sticky actions without removing actions', () => {
  const { document, root, row } = fixture();
  row.slot = 'footer';
  row.layout.pin = 'sticky';
  const tabs: ThemeLayoutNode = { id: 'tabs', alias: 'core.tabs', layout: { mode: 'flow' }, slot: 'footer' };
  root.children = [row, tabs];
  applyMobileDefaults(document);
  assert.equal(row.slot, 'body');
  assert.equal(row.layout.pin, undefined);
  assert.equal(tabs.slot, 'footer');
  assert.equal(root.children.length, 2);
});

void test('generated summaries do not print labels and values twice', () => {
  const { document, root, row } = fixture();
  row.alias = 'core.list-item';
  row.props = { title: '课程费用', description: '¥68', note: '已支付' };
  assert.ok(row.children);
  row.children[0].props = { text: '课程费用' };
  row.children[1].props = { text: '¥68', variant: 'price' };
  root.children = [row];
  applyMobileDefaults(document);
  assert.deepEqual(row.props, { note: '已支付' });
  assert.equal(row.children.length, 2);
});
