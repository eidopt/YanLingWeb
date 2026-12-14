import { CORE_COMPONENTS } from '../../theme-layout/componentCatalog';
import type { ThemeLayoutDocument, ThemeLayoutNode } from '../types';
export { CORE_COMPONENTS };

export function createScreenNode(id: string, title: string, children: ThemeLayoutNode[] = []): ThemeLayoutNode {
  return {
    id,
    alias: 'core.screen',
    layout: { mode: 'flow', width: '100%' },
    props: { title },
    children,
  };
}

export function createBlankDocument(themeId = 'blank-agent-document'): ThemeLayoutDocument {
  const layout = createScreenNode('home-screen', '首页');
  return {
    version: 1,
    themeId,
    themeName: '空白测试模板',
    pageName: '首页',
    description: 'Agent evaluation blank document',
    components: CORE_COMPONENTS,
    defaultPageId: 'home',
    pages: [{ id: 'home', name: '首页', layout }],
    layout,
  };
}
