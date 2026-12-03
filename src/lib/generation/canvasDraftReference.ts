/**
 * Canvas field spec for Compose vision reconstruction.
 * Author: Mike
 */

export const canvasDraftReferenceMarkdown = `
# 画布字段 Spec（Compose 视觉重建）

**Author:** Mike  
**Updated:** 2026-11-02  
**Source of truth：**  
\`src/lib/canvasModel.ts\` · \`src/lib/canvasElementSchema.ts\` · \`src/lib/chartTypes.ts\` · \`src/lib/chartSettings.ts\` · \`src/lib/chartPatterns.ts\` · \`src/lib/generation/canvasDraftSchema.ts\`

**用途：** Compose「看蓝图重建画布」的 system prompt 会附上本文（\`canvasDraftPrompts.ts\`）。只写字段语义与约束；枚举与类型由 Zod response schema 约束，不要在本文重复大段枚举表。

**硬规则：**

1. 坐标单位是画板像素；原点左上；\`width/height > 0\`；框必须落在画板内（\`x+width ≤ W\`，\`y+height ≤ H\`）。
2. 文案与数字以 CreationPlan 为唯一事实源；蓝图只决定布局、层级、颜色与风格，禁止 OCR 蓝图数字覆盖 plan。
3. 图片 \`src\` 必须是 \`asset:<id>\`；每个引用都必须在 \`assets[]\` 声明。
4. 颜色按槽位写（\`palette[i]\`、\`series[i].color\`、\`rowColors[i]\`、\`chartSettings\` 固定角色色）。
5. 省略：\`sourceDslNodeId\`、\`layoutDetached\`、\`locked\`、\`semanticRole\`、\`fontAssets\`、slide/document 外壳。

---

## 1. 草稿外形

\`\`\`ts
{
  background?: {
    fill?: { kind: 'color' | 'gradient'; value: string },
    image?: { src: 'asset:<id>', fit?, offsetX?, offsetY?, scale?, opacity?, vignette? }
  },
  elements: CanvasElement[],   // 数组顺序 = 绘制顺序（后绘在上）
  assets: DraftAsset[]
}
\`\`\`

\`fill\` 与 \`image\` 可共存。\`kind: 'color'\` → CSS 颜色；\`kind: 'gradient'\` → 完整 \`linear-gradient(...)\` / \`radial-gradient(...)\`。

背景色只写在 \`background\`，不要再铺一个覆盖全画板的 \`shape\` 当底色。

蓝图里铺满整个画面的照片 / 插画 → 用 \`background.image\`（\`fit: 'cover'\`，对应 asset 的 \`target.kind: 'background'\`），必要时加 \`fill\` 或半透明 shape 面板保证文字可读。不要把满版图缩成一个小 image 框。

---

## 2. 从蓝图换算坐标

蓝图与画板**比例相同、像素数不同**。按比例换算，不要照抄蓝图像素：

\`\`\`
x = 元素左边缘在蓝图中的横向占比 × W
y = 元素上边缘在蓝图中的纵向占比 × H
width  = 元素宽度占比 × W
height = 元素高度占比 × H
\`\`\`

**忠实还原蓝图构图，不要套模板。** 逐个元素量它在蓝图里的位置和大小占比，而不是先定页边距再自上而下堆叠。蓝图是左右分栏、满版图、大数字主视觉、出血到边缘、非对称排版，画布就是同样的结构；图片在蓝图里多大就给多大的框。

- 蓝图里明显对齐的一组元素（同一列 / 同一行 / 同一网格），\`x\` 或 \`y\` 与尺寸取同一个值，不要各算一次导致参差。
- 蓝图里的叠放（文字压在图片、色块、半透明面板上）要保留，按绘制顺序先底后上；其它元素的框之间留出蓝图里同等比例的空隙，不要互相挤压。
- 出血到画板边缘的图片 / 色块就贴边（\`x = 0\` 或 \`x + width = W\`），不要内缩成带页边距的小框。
- 最后自检一遍：\`x ≥ 0\`、\`y ≥ 0\`、\`x+width ≤ W\`、\`y+height ≤ H\`。超一个像素整稿都会被拒。

---

## 3. 元素公共字段

| 字段 | 说明 |
|------|------|
| \`id\` | 文档内唯一，kebab-case，如 \`headline\`、\`chart-revenue\`、\`icon-growth\` |
| \`type\` | \`chart\` \\| \`text\` \\| \`image\` \\| \`shape\` |
| \`name\` | 可省略；编译器用 id 补 |
| \`x, y, width, height\` | 框（px），整数 |
| \`rotation\` | 可省略，默认 0；除蓝图里明显斜置外都省略 |

元素总数一般 8–30 个：结构、数据和营造氛围的元素（背景图、大插画、色块、面板）都要建模，只跳过细碎无意义的点缀。

---

## 4. Text

必填 \`content\`、\`fontSize\`、\`fontWeight\`、\`color\`、\`align\`；可选 \`role\`（headline/subheadline/body/stat/caption）、\`fontFamily\`、\`backgroundColor\`、\`letterSpacing\`、\`lineHeight\`、\`underline\`、\`strikethrough\`、\`curveAmount\`。

- \`align\` 只管框内对齐，**不改变框位置**。右对齐文字仍要把框放到右侧，别用 \`align: 'right'\` 代替 \`x\`。
- 框高至少 \`fontSize × 1.2\`；多行文案按 \`行数 × fontSize × 1.35\` 估高，宽度不足会截断。
- 框宽至少能放下内容：中文约 \`fontSize × 字数\`，英文约 \`fontSize × 0.55 × 字符数\`；放不下就缩 \`fontSize\` 或加宽。
- \`fontWeight\` 用百位整数（400/500/600/700/800）。headline 一般 700+，正文 400–500。
- 参考量级（按 W 缩放）：headline ≈ \`W × 0.07\`，subheadline ≈ \`W × 0.035\`，正文 ≈ \`W × 0.02\`，\`stat\` 大数字可到 \`W × 0.12\`。
- 一个 text 元素只放一段语义。标题和副标题分成两个元素，不要用 \`\\n\` 拼在一起。
- \`content\` 必须来自 CreationPlan（headline / subheadline / description / data 的名称与数值），不要编造数字，也不要写 \`Lorem ipsum\` 或 \`Your text here\` 这类占位。

---

## 5. Shape

必填 \`shapeKind\`；可选 \`fill\`、\`stroke\`、\`strokeWidth\`、\`strokeStyle\`、\`radius\`、\`opacity\`、\`shadow\`、\`arrowHead\`、\`fillPattern*\`、\`fillImage\`、内嵌 \`text\`。

- 用途限于：色块 / 分隔线 / 装饰底板 / 箭头 / 徽标底。蓝图里的图标、插画、照片一律走 \`image\` + assets，不要用 shape 拼。
- \`shadow\` 用 \`none\` / \`soft\` / \`medium\` / \`strong\`，和 chart \`boxStyle.shadow\`、image \`border.shadow\` 同一套；省略即 none。不要写 CSS 字符串。
- \`line\`、\`lineDashed\`、\`curve\`、\`arrow\` 是线型：用 \`stroke\` + \`strokeWidth\`，\`fill\` 无效；细线也要给正的 \`height\`（如 2–4）。
- 圆角矩形 = \`shapeKind: 'rect'\` + \`radius\`；圆 = \`circle\`（\`width === height\`）。
- 需要可读标签时优先「底层 shape + 上层独立 text」两个元素；内嵌 \`text\` 只用于 shape 内居中的短标签，且必须同时给 \`align\`、\`verticalAlign\`、\`color\`、\`fontSize\`、\`fontWeight\`、\`content\`。

---

## 6. Image

必填 \`src: 'asset:<id>'\`、\`fit\`；可选 \`alt\`、\`opacity\`、\`vignette\`、\`colorMap\`、\`crop\`、\`border\`、\`adjustments\`。

- 图标 / 插画用 \`fit: 'contain'\`；照片、满幅底图用 \`fit: 'cover'\`。
- 图标框一般是正方形（\`width === height\`，48–160px）。
- \`colorMap\`：键 = SVG 原色（小写 \`#rrggbb\` 或 \`currentColor\`），值 = 替换色。只处理实色，渐变改不了。给 Iconify 单色图标换主题色时用它。
- 不要写外链 URL、\`data:\` URI 或本地文件名，只能写 \`asset:<id>\`。

---

## 7. Chart

必填 \`chartType\`（一个具体 kind）、\`data\`；可选 \`title\`、\`seriesLabel\`、\`palette\`、\`boxStyle\`、\`chartSettings\`、\`mapScope\`、\`valueSeriesIndex\`、\`labelSeriesIndex\`。

\`\`\`ts
ChartData = {
  xAxis: string[],                       // 类别 / 节点 / 路径
  series: Array<{
    name: string;                        // 必填非空
    data: number[];                      // 纯数字，禁止 null / 字符串 / '12%'
    color?; pattern?; pointColors?; markPoints?
  }>,
  rowColors?, rowPatterns?, edgeTargets?
}
\`\`\`

**通用约束**

- 每个 \`series[i].data.length\` 必须等于 \`xAxis.length\`，且所有 series 等长。缺值补 0，不要留空。
- 数字只写裸数值；单位放 \`chartSettings.valueLabelUnit\` 或标题里。百分比写 \`38\` 不写 \`'38%'\`。
- 至少 1 个 series；\`series[i].name\` 是图例文字，要有意义（\`Revenue\` 而非 \`series1\`）。
- 图表框别小于 260×180；饼图 / 雷达 / 仪表接近正方形。
- 取色优先级：**pointColors > rowColors > series.color > palette[index % length]**。\`palette\` 长度不足会绕回复用，需要区分就显式写 \`series[i].color\` 或 \`rowColors[i]\`。

**按图表族的数据形状**

| 图表族 | 约束 |
|--------|------|
| bar / line / area 及其 grouped、stacked、percentStacked 变体 | 多 series，每个 series 与 xAxis 等长 |
| categoryBar / categoryHorizontalBar | 1 列 series，一根柱一个类别，颜色走 \`rowColors[i]\` |
| pie / donut / halfDonut / rose / funnel / pyramid / pictorialBar | **1** 列 series；\`xAxis\` 是分片名；\`rowColors[i]\` 给每片上色 |
| gauge / progressBar | 1 个类别 + 1 个 0…100 的值 |
| gaugeRing | 多类别，每项 0…100 |
| candlestick | 顺序固定的 **4** 列 series：Open / Close / Low / High |
| radar | \`xAxis\` 是维度名，每个 series 一条闭合折线 |
| waterfall / horizontalWaterfall | 第一项通常是 Total，其余为增减量 |
| graph / circularGraph / sankey / verticalSankey / mapLines | **必须** \`edgeTargets\`：\`xAxis[i] → edgeTargets[i]\` 是一条边，\`series[0].data[i]\` 是权重，三者等长 |
| tree* / radialTree / treemap | \`xAxis\` 是 \`/\` 分隔的**叶子路径**（\`Root/Group/Leaf\`），值在叶子上 |
| sunburst / sunburstLevel | 同上路径写法，至少两层 |
| heatmap | \`xAxis\` 是列，每个 series 是一行 |
| calendarHeatmap / verticalCalendarHeatmap | \`xAxis\` 是 \`YYYY-MM-DD\` |
| map / mapScatter / mapPie | \`xAxis\` 是地区 / 城市名，需匹配 \`mapScope\` |
| divergingBar | 1 列含正负值的 series；左右色走 \`chartSettings.divergingLeftColor\` / \`divergingRightColor\`，不要靠 palette |

**chartSettings 常用键**

\`showTitle\`、\`titleAlign\`、\`showLegend\`、\`legendAlign\`、\`legendVerticalAlign\`、\`showValueLabels\`、\`valueLabelUnit\`、\`showXAxis\`、\`showYAxis\`、\`showGridLines\`、\`showAxisLine\`、\`stacked\`、\`smooth\`、\`lineWidth\`、\`barWidth\`、\`barBorderRadius\`、\`showVisualMap\`、\`visualMapMinColor\` / \`visualMapMaxColor\`、\`candlestickRisingColor\` / \`candlestickFallingColor\`。

- 页面已经有独立标题 text 时不要再开 \`showTitle\`；\`title\` 留空。
- 单系列图关掉 \`showLegend\`。
- 数字一律来自 CreationPlan \`page.data\`；plan 没给的维度不要自己编。

---

## 8. assets

\`\`\`ts
DraftAsset = {
  id: string,
  kind: 'icon' | 'photo' | 'illustration',
  query?: string,               // icon 必填：最贴切的 Iconify 英文搜索词
  queryFallbacks?: string[],    // icon：最多 9 个近义英文关键词，按相似度从高到低
  prompt: string,               // 生成提示（icon 未命中 / photo / illustration）
  target: { kind: 'element'; elementId } | { kind: 'background' }
}
\`\`\`

- 最多 8 个 asset，按视觉重要性取舍。
- \`kind\` 路由：\`icon\` 先查 Iconify，全部关键词都没命中才用矢量模型生成；\`photo\` 走实景位图模型；\`illustration\` 走矢量插画模型。
- \`query\` / \`queryFallbacks\` 必须是 **Iconify kebab-case**：小写单词用 \`-\` 连接，和库里的图标名一样（\`address-book\`、\`trending-up\`、\`ad-circle-filled\`）。1–3 段，不要空格、不要下划线、不要整句、不要中文、不要带 \`icon\` / \`flat\` / \`vector\` 这类风格词。
- \`queryFallbacks\` 给足 9 个不同说法（同义词、上位词、相近物件），别只改单复数：\`revenue-growth\` → \`growth\`, \`trending-up\`, \`chart-increase\`, \`arrow-up\`, \`profit\`, \`finance\`, \`analytics\`, \`bar-chart\`, \`money\`。
- \`prompt\` 是生成兜底用的完整描述（含主体、构图、配色、留白），照片写实景细节，插画写扁平矢量风格。
- 每个 \`asset:<id>\` 引用必须有对应 assets 项；目标 image 元素的 \`src\` 必须等于 \`asset:<id>\`，\`target.kind: 'background'\` 时 \`background.image.src\` 必须等于 \`asset:<id>\`。
- 一个 asset 只服务一个目标；两处要同一张图就建两个 asset。

---

## 9. 常见错误自查

1. 框越界，或 \`x+width\` 刚好超出画板几像素。
2. 图片 \`src\` 写了 URL / 文件名，或 assets 里少了对应 id。
3. \`series[i].data\` 与 \`xAxis\` 不等长；单系列图表给了多列。
4. 关系图 / 桑基缺 \`edgeTargets\`；树图 / 旭日没用 \`/\` 路径。
5. 数据里出现 \`'38%'\`、\`null\`、\`'1,200'\` 这类非数字。
6. 文字框太窄或太矮导致截断；标题和副标题塞进同一个 text。
7. 用 shape 拼图标，或用满屏 shape 代替 \`background\`。
8. 图表已开 \`showTitle\`，页面上又放了一个标题 text（重复标题）。
9. \`query\` / \`queryFallbacks\` 用了空格（\`trending up\`）而不是 kebab-case（\`trending-up\`），或只有 1–2 个词 / 写成中文 / 整句。
10. 编造 plan 里没有的数字、公司名、日期。
`.trim();
