# 移动端布局与 AI 生成验收

## 在编辑器中使用

在节点编辑弹窗里，选择页面根节点下的普通流式区块，在「滚动时的位置」中选「吸顶」或「右下角悬浮」。每页每种最多一个。固定结算栏、底部导航放在 footer 槽位。悬浮操作以正文区域为定位基准，滚到末尾时为按钮预留空间。

在横向容器中选择「容器滚动 → 横向滑动」，为各子项设置固定宽度。纵向容器、面板和网格可以选择「纵向滚动」，并指定高度或最大高度。未指定时按 240px 限高。普通长列表使用页面自身的滚动区即可。

## Schema

下面三个节点可以直接放在 core.screen 的 children 中。

```json
[
  {
    "id": "filters",
    "alias": "core.row",
    "layout": { "mode": "flow", "width": "100%", "pin": "sticky", "scroll": "x" },
    "props": { "gap": "8px" },
    "children": []
  },
  {
    "id": "choices",
    "alias": "core.stack",
    "layout": { "mode": "flow", "width": "100%", "scroll": "y", "maxHeight": "240px" },
    "children": []
  },
  {
    "id": "help",
    "alias": "core.button",
    "layout": { "mode": "flow", "pin": "floating" },
    "props": { "label": "帮助" }
  }
]
```

- 布局属性与组件参数优先于组件默认值，显式 props.style 优先级最高。避免在多个地方设置同一个尺寸。layout 的数字尺寸沿用百分比约定，固定尺寸请使用带 px 的字符串。行内子节点 layout.width 为 100% 时占用剩余空间。
- pin 和 scroll 可以用 none 取消。吸顶区域应有不透明背景。底部操作栏使用 slot 为 footer 的直接子节点。
- 手机预览支持用 --safe-area-top 和 --safe-area-bottom 模拟安全区。未设置时读取浏览器环境变量，保留最小内边距。
- 默认规范位于 shared/theme-layout/mobileLayout.ts。以 375px 为设计宽度，左右留白 16px，区块间距 12px。辅助文字最小 12px，正文默认 15px，标题 18px，主要按钮最小高度 44px。

## 生成与验收

设计、页面生成、局部修复和审查共享移动端提示。填充和修复工具接受与 props 同级的 layout、slot。生成端规范化默认值，再按 320px 的可用宽度估算固定尺寸、行间距和网格列宽。发现问题时返回节点 ID、路径和修复建议，走已有局部修复与复检流程。仍不合格的结果不会作为通过的模板返回。AI 编辑仅为新插入节点补默认值，比较编辑前后的布局问题，避免重排用户已编辑的页面。

运行 `pnpm test:mobile-layout` 检查三档宽度下的真实浏览器滚动与安全区。需要 Playwright Chromium，使用本机 Chrome 时可运行 `CHROME_CHANNEL=chrome pnpm test:mobile-layout`。运行 `node --import tsx --test shared/agent/validation/mobileLayout.spec.ts` 检查规则和回滚。后端 schemaGenerator.agent.spec.ts 使用模拟模型响应验证填充和修复。

### 如何验证 90% 目标

静态检查不能推断字体实际换行、复杂 CSS 计算结果、遮挡、图片内容或与参考图的相似度。浏览器回归脚本用于开发验证，线上生成不会自动启动 Chrome。

建议固定一组覆盖电商、工具、内容、表单、社交等场景的授权参考图和素材。同一机型、字体与数据下每张图独立生成至少三次，保留首次与修复后的结果。分别记录区域结构、尺寸与间距、排版、配色与素材、滚动行为的偏差。发生溢出、关键操作被遮挡或导航断链时单独标为失败。提前约定各项权重和允许误差，分别报告单页得分与达到 90 分的样本比例。仅有文字需求时报告布局规范符合情况。
