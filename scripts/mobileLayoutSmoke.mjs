import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = resolve('templates_json/preview');
const template = JSON.parse(await readFile('mock/service-center.json', 'utf8'));
const screen = template.layoutDocument.pages[0].layout;
let index = 0;
function node(type, props, layout = {}, children = []) {
  return { id: 'mobile-' + ++index, alias: 'core.' + type, layout: { mode: 'flow', ...layout }, props, children };
}
const labels = Array.from({ length: 12 }, (_, i) => '服务项目 ' + (i + 1));
screen.children = [
  node('text', { text: '社区服务' }, { height: '90px' }),
  node(
    'row',
    { gap: 16, style: { gap: '8rpx', padding: '8px', background: '#fff' } },
    { pin: 'sticky', scroll: 'x', width: '100%' },
    labels.map((text) => node('text', { text }, { width: '96px' })),
  ),
  node(
    'stack',
    { gap: 8 },
    { scroll: 'y', height: '112px', width: '100%' },
    labels.map((text) => node('text', { text }, { height: '36px' })),
  ),
  ...labels.map((text) => node('text', { text }, { height: '64px', width: '100%' })),
  node('button', { label: '帮助' }, { pin: 'floating' }),
  { ...node('button', { label: '提交' }, { width: '100%' }), slot: 'footer' },
];
template.layoutDocument.layout = screen;
const server = await createServer({
  root,
  resolve: { alias: { domain: resolve('src/domain'), state: resolve('src/state') } },
  cacheDir: resolve('node_modules/.vite-mobile-smoke'),
  configFile: resolve(root, 'vite.config.ts'),
  server: { host: '127.0.0.1', port: 0, open: false },
  plugins: [
    {
      name: 'mobile-layout-test',
      configureServer(vite) {
        vite.middlewares.use('/mobile-presets', async (_req, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(
            await vite.transformIndexHtml(
              '/mobile-presets',
              `<div id="root"></div>
            <script type="module">
              import 'src/app/globals.css';
              import {createRoot} from 'react-dom/client';
              import {createElement as h} from 'react';
              import {ThemeCard} from 'ui/theme_card';
              import {ThemePreview} from 'ui/theme_preview';
              import {normalizeThemeLayoutDocument} from 'ui/layout/types';
              import {DynamicThemeRenderer,useDynamicThemeRendererController} from 'ui/renderer';
              import {useCanvasNodeShellRenderer} from 'ui/editor/controllers/useCanvasNodeShellRenderer';
              import {applyEditorAiEditInstructions} from 'ui/editor/services/aiEditInstructions';
              import {captureCanvasView} from 'ui/editor/services/canvasViewIndex';
              import editorStyles from 'ui/editor/ThemeLayoutBuilder.module.css';
              function Editor({theme}) {
                const {renderBuilderNodeShell} = useCanvasNodeShellRenderer({
                  currentDocument: theme.layoutDocument, setBuilderNodeRef: () => {},
                  builderNodeRefs: {current:{}}, draggingAlias:'', draggingNodeId:''
                });
                const controller = useDynamicThemeRendererController({
                  layoutDocument: theme.layoutDocument, runtime: theme.runtime,
                  screenPreset: 'mobile', renderNodeShell: renderBuilderNodeShell
                });
                return h(DynamicThemeRenderer, {controller});
              }
              const root = createRoot(document.getElementById('root'));
              window.showPreset = (t, key) => {
                const theme = {...t, id:t.templateId, layoutDocument:normalizeThemeLayoutDocument(t.layoutDocument),
                  runtime:{id:t.templateId,cssVars:t.cssVars,componentTemplates:t.componentTemplates}};
                window.checkEdit = () => {
                  const doc = theme.layoutDocument;
                  const result = applyEditorAiEditInstructions(doc, [
                    {type:'update_props',nodeId:doc.layout.id,props:{title:'回滚测试'}},
                    {type:'insert_node',alias:'core.screen',nodeId:'fake-screen',parentId:doc.layout.id}
                  ]);
                  return result.errors.length && !result.applied.length && result.document === doc;
                };
                window.readView = () => captureCanvasView(theme.layoutDocument);
                root.render(h('div',{key,id:'case-'+key},
                  h('div',{id:'preview'},h(ThemePreview,{theme})),
                  h('div',{id:'editor','data-canvas-root':theme.layoutDocument.layout.id,className:editorStyles.canvasScaleShell,style:{height:672, position:'relative'}},h(Editor,{theme})),
                  h('div',{id:'thumb',style:{width:264}},h(ThemeCard,{theme,onClick:()=>{}}))));
              };
            </script>`,
            ),
          );
        });
        vite.middlewares.use('/mobile-test', async (_req, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(
            await vite.transformIndexHtml(
              '/mobile-test',
              `<div id="root"></div>
        <script type="module">
          import 'src/app/globals.css';
          import {createRoot} from 'react-dom/client';
          import {createElement} from 'react';
          import {TemplatePreview} from '/src/TemplatePreview.tsx';
          createRoot(document.getElementById('root')).render(createElement(TemplatePreview,{file:'mobile-test.json',device:'mobile'}));
        </script>`,
            ),
          );
        });
      },
    },
  ],
});
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
  const page = await browser.newPage({ viewport: { width: 480, height: 800 } });
  await page.route('**/templates_json/mobile-test.json', (r) => r.fulfill({ json: template }));
  await page.goto(server.resolvedUrls.local[0] + 'mobile-test');
  const screenElement = page.locator('section.app-render-scope').first();
  await screenElement.waitFor({ timeout: 10000 });
  for (const width of [320, 375, 414]) {
    const result = await screenElement.evaluate((s, width) => {
      s.parentElement.style.width = width + 'px';
      s.style.setProperty('--safe-area-bottom', '34px');
      s.style.setProperty('--safe-area-top', '26px');
      const main = s.querySelector('[data-layout-viewport]');
      const x = s.querySelector('[data-layout-scroll=x]');
      const y = s.querySelector('[data-layout-scroll=y]');
      const sticky = s.querySelector('[data-layout-pin=sticky]');
      const floating = s.querySelector('[data-layout-pin=floating]');
      const footer = s.lastElementChild;
      const rect = (e) => e.getBoundingClientRect();
      main.scrollTop = 0;
      const bottom = rect(floating).bottom;
      x.scrollLeft = 45;
      y.scrollTop = 45;
      const independent = main.scrollTop === 0 && x.scrollLeft === 45 && y.scrollTop === 45;
      main.scrollTop = main.scrollHeight;
      return {
        independent,
        width: Math.round(rect(s).width),
        gap: getComputedStyle(x).gap,
        sticky: main.scrollTop > 90 && Math.abs(rect(sticky).top - rect(main).top) < 1,
        floating:
          rect(floating).bottom === bottom &&
          bottom < rect(footer).top &&
          rect(main.lastElementChild).bottom <= rect(floating).top,
        safe:
          getComputedStyle(footer).paddingBottom === '34px' &&
          getComputedStyle(s.firstElementChild).paddingTop === '26px',
        overflow: main.scrollWidth - main.clientWidth,
      };
    }, width);
    assert.deepEqual(result, {
      independent: true,
      width,
      gap: '4px',
      sticky: true,
      floating: true,
      safe: true,
      overflow: 0,
    });
    console.log('Mobile layout passed at', width);
  }

  await page.goto(server.resolvedUrls.local[0] + 'mobile-presets');
  await page.waitForFunction(() => typeof window.showPreset === 'function');
  let count = 0;
  for (const file of (await readdir('mock')).filter((name) => name.endsWith('.json'))) {
    const preset = JSON.parse(await readFile(resolve('mock', file), 'utf8'));
    for (const { id, layout } of preset.layoutDocument.pages) {
      Object.assign(preset.layoutDocument, { defaultPageId: id, layout });
      await page.evaluate(([preset, key]) => window.showPreset(preset, key), [preset, ++count]);
      await page.locator('#case-' + count + ' #thumb section').waitFor({ state: 'attached' });
      const errors = await page.evaluate(async () => {
        await Promise.all(Array.from(document.images, (img) => img.decode()));
        const errors = [];
        const thumb = document.querySelector('#thumb section');
        const frame = thumb.closest('[data-theme-thumbnail]');
        if (getComputedStyle(thumb).borderRadius !== '0px' || getComputedStyle(frame).borderRadius === '0px') {
          errors.push('thumbnail must have one rounded frame');
        }
        const bounds = thumb.getBoundingClientRect();
        const box = frame.getBoundingClientRect();
        if (Math.abs(bounds.height - box.height) > 2 || Math.abs(bounds.width - box.width) > 2)
          errors.push('cropped thumbnail');
        const preview = document.querySelector('#preview');
        const editor = document.querySelector('#editor');
        editor.style.width = '375px';
        editor.style.transform = 'scale(0.65)';
        if (!window.checkEdit()) errors.push('unsafe root insertion or partial edit');
        const view = window.readView();
        const viewport = editor.querySelector('[data-layout-viewport]');
        const el = viewport.querySelector('[data-builder-node-id]');
        const entry = view?.nodes.find(n => n.id === el?.dataset.builderNodeId);
        if (!entry || Math.abs(entry.bounds.width - el.offsetWidth) > 1 || !view.nodes.some(n => n.bounds.visible)) {
          errors.push('invalid scaled canvas measurements');
        } else {
          viewport.scrollTop = viewport.scrollHeight;
          const moved = window.readView().nodes.find(n => n.id === entry.id);
          if (!moved || Math.abs(entry.bounds.y - moved.bounds.y - viewport.scrollTop) > 1)
            errors.push('canvas scroll mismatch');
          viewport.scrollTop = 0;
        }
        editor.style.transform = '';
        if (editor.querySelector('section').offsetHeight !== editor.offsetHeight) {
          errors.push('phone does not fill the editor frame');
        }
        for (const width of [320, 375, 414]) {
          for (const host of [preview, editor]) {
            host.style.width = width + 'px';
            const viewport = host.querySelector('[data-layout-viewport]');
            if (host.querySelector('section').offsetWidth !== width || viewport.scrollWidth > viewport.clientWidth + 1)
              errors.push([width, host.id, 'horizontal overflow']);
            viewport.scrollTop = viewport.scrollHeight;
            if (viewport.lastElementChild.getBoundingClientRect().bottom > viewport.getBoundingClientRect().bottom + 2)
              errors.push([width, host.id, 'unreachable last row']);
            viewport.scrollTop = 0;
            for (const el of host.querySelectorAll(
              'p,h2,img,button:not([class*=canvasDelete]):not([class*=resizeHandle])',
            )) {
              if (el.scrollWidth > el.clientWidth + 2 || (el.offsetWidth < 24 && el.textContent.length > 2))
                errors.push([width, host.id, 'squeezed', el.textContent]);
            }
          }
          const images = (host) =>
            Array.from(host.querySelectorAll('img'), (img) => [img.offsetWidth, img.offsetHeight]);
          const a = images(preview),
            b = images(editor);
          if (a.length !== b.length || a.some(([w, h], i) => Math.abs(w - b[i][0]) > 2 || Math.abs(h - b[i][1]) > 2))
            errors.push([width, 'editor image dimensions differ', a, b]);
        }
        return errors;
      });
      assert.deepEqual(errors, [], file + ' ' + id + ' ' + JSON.stringify(errors));
    }
  }
  console.log('Checked', count, 'preset pages in preview, editor and gallery.');
} finally {
  await browser?.close();
  await server.close();
}
