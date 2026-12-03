# Brand Kit Design

**Date:** 2026-08-07
**Author:** Mike
**Status:** Approved for planning

## Goal

引入 Brand（品牌）能力，让用户把「品牌说明 + 字体 + 颜色 + 图表配色」沉淀成一套可复用规则，并在两个位置使用：

1. **Compose 页面**：作为 AI 生成的品牌约束（替代现有 Style 选择器）。
2. **画布页面**：新元素自动套用品牌样式；也可一次性刷新整个画布。

首期只做 Guidelines / Fonts / Colors / Chart 四块，不做 Logo、素材库、模板、团队共享与品牌管控。

## Background

### 现有 Style

- `src/data/composerOptions.ts` 的 `styleOptions` 是 12 个纯提示词标签（Business / Cartoon / Dark …），只有 `label` 和 `value`，**没有任何字体或颜色配置**。
- `CreatePage.tsx` 中 Style **必选**（未选时报 `Select a style before generating.`）。
- `styleId` 通过 FormData 传到服务端，最终只在三处被翻译成 `styleLabel` 拼进提示词：`prompts.ts`、`layoutPrompts.ts`、`backgroundPrompt.ts`。
- 页面配色目前完全由 AI 决定：`fillLayoutContent` 让模型返回 text color / shape fill / chart palette。

### 现有字体体系

- `src/lib/fonts.ts` 只认两类字体：`canvasFontOptions` 里的 8 个系统字体，以及 Google Fonts。
- `normalizeCanvasFontFamily()` 对任何非系统字体都调用 `buildGoogleFontFamilyValue()`，即**默认当作 Google Font**。
- 导出前 `ensureCanvasTextFontsLoaded()` 会对所有非系统字体调 `preloadGoogleFonts()`；`loadGoogleFont()` 中 `ensureStylesheet()` 的 reject 没有被捕获，**一个不存在于 Google Fonts 的字体名会让导出整体抛错**。上传字体必须绕开这条路径。

### 现有画布结构

- 左侧 `toolRail` + `LeftToolPanel`，工具由 `ToolId`（`src/components/canvas/canvasToolPanelContent.ts`）枚举。
- `ChartElement.palette: string[]`，默认 `['#4285f4', '#34a853', '#fbbc04', '#ea4335', '#7c3aed']`。
- `TextElement.color`、`ShapeElement.fill`、`ShapeElement.text` 各自独立存色，画布没有「标题/正文」这类语义层级（`TextRole` 仅由 AI 生成路径填充，用户手动建的文本没有 role）。
- localStorage 既有用法参考 `src/lib/recentFonts.ts`。

## Decisions (confirmed)

1. **概念统一为 Brand**：现有 12 个 Style 升级为**预置 Brand**，用户自建的叫**我的 Brand**。两者在同一个选择器中分组展示。
2. **预置 Brand 配置完整**：12 个预置各自补齐默认字体、品牌色库、文本默认色、Shape 默认色、Chart 扩展色，行为与我的 Brand 完全一致。
3. **Compose 保持必选**（修订早期「非必选」的结论）：必须从预置或我的 Brand 中选一个才能生成，不降低现有生成质量。
4. **生成侧只做提示词约束**：Brand 信息拼进 prompt，**不做任何生成后处理**。AI 仍自行决定每页配色，以免深色背景下文字不可读。
5. **画布侧才做强制套用**：切换 Brand 只影响之后新增的元素；已有内容需用户点「应用到当前设计」并确认。
6. **不做语义字体角色**：一个 Brand 有多个字体 + 一个默认字体，不区分标题/副标题/正文。
7. **颜色只支持纯色**，不支持渐变；不支持排序，按添加顺序使用；同一 Brand 内去重。
8. **Chart 只配扩展色**，取色顺序为品牌色 → 扩展色 → 随机色；不在 Brand 中配置坐标轴/网格线/图例等样式。
9. **画布文档不存 brandId**：只存最终样式结果与 `fontAssets`。Brand 可物理删除，不做引用检查，删除后不显示「不可用」。
10. **Brand 与项目弱绑定**：`projects.brand_kind` / `brand_id` 记录当前选择；打开项目时恢复，画布内切换立即写回。无全局 localStorage。
11. **PPTX 导出遇到上传字体不特殊处理、不提示**（照写字体名，接受 PowerPoint 回退）。

## Architecture

```text
src/data/brandPresets.ts        预置 Brand（12 个，只读）
src/lib/brandModel.ts           Brand 类型、颜色规范化/去重、取色顺序
src/lib/brandStore.ts           我的 Brand CRUD（Supabase）
src/lib/brandFonts.ts           上传字体清单写入文档 + FontFace 加载
src/lib/brandSelection.ts       BrandSelection 解析与 projects 列映射
src/lib/brandApply.ts           纯函数：把 Brand 套用到 CanvasDocument / 单个新元素

src/lib/anchoredPopover.ts      弹层定位（翻转 / 贴边 clamp）

src/components/brand/BrandPicker.tsx    Compose 与画布共用的两 tab 选择器
src/components/canvas/BrandPanel.tsx    画布左栏 Brand 面板（选择 + 预览 + 管理）
src/components/canvas/BrandEditor.tsx   个人 Brand 的分区编辑器

```

Brand CRUD 与字体 Storage 操作沿用现有 `userAssetStore.ts` 模式，由浏览器 Supabase client 直连并依赖 RLS，不另建 Nitro API。

数据流：

```text
Compose:  BrandPicker → brandId ──► FormData ──► GenerateInput.brand
                                                    └─► prompts.ts / layoutPrompts.ts / backgroundPrompt.ts

画布:     BrandPanel → 选中 Brand ──┬─► 新元素插入时 applyBrandToNewElement()
                                    └─► 「应用到当前设计」→ 确认 → applyBrandToDocument() → 单次 undo
```

## Data model

### `brands`（新表）

```sql
create table public.brands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  guidelines jsonb not null default '{}'::jsonb,
  brand_colors jsonb not null default '[]'::jsonb,
  chart_extension_colors jsonb not null default '[]'::jsonb,
  text_color text,
  shape_color text,
  map_area_color text,
  map_border_color text,
  default_font_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
```

`guidelines` 结构：

```ts
type BrandGuidelines = {
  industry?: string;
  audience?: string;
  values?: Array<{ name: string; note?: string }>;
  style?: string;
  notes?: string;
};
```

`brand_colors` / `chart_extension_colors` 为 `Array<{ value: string; name?: string }>`，`value` 统一存小写 `#rrggbb`。

### `brand_fonts`（新表）

```sql
create table public.brand_fonts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  family text not null,
  value text not null,
  source text not null check (source in ('system', 'google', 'upload')),
  faces jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  unique (brand_id, family)
);
```

- `faces` 仅 `source = 'upload'` 使用：`Array<{ weight: number; style: 'normal'|'italic'; storagePath: string; mediaType: string; byteSize: number }>`。
- `brands.default_font_id` 加 `references public.brand_fonts(id) on delete set null`（建表后用 `alter table` 补，避免循环依赖）。
- 两张表均 enable RLS，四条策略（select/insert/update/delete）全部按 `(select auth.uid()) = user_id`，与 `user_assets` 迁移写法一致。

### Storage bucket `brand-fonts`

- `public = true`（与 `user-assets` 同策略：路径不可猜，写权限仍由 `storage.objects` RLS 控制）。
- `file_size_limit`：5 MB / 文件。
- `allowed_mime_types`：`font/woff2`、`font/woff`、`font/ttf`、`font/otf`、`application/font-woff`、`application/x-font-ttf`、`application/vnd.ms-opentype`（浏览器对字体 MIME 上报不一致，需放宽并在服务端按扩展名兜底校验）。
- 路径：`${userId}/${brandId}/${fontId}/${weight}-${style}.${ext}`，`storage.foldername(name)[1]` 即 userId，复用 `user_assets` 的四条 storage 策略写法。

### 预置 Brand（`src/data/brandPresets.ts`）

```ts
export type BrandPreset = {
  id: string;          // 复用现有 styleOptions.value，如 'business'
  label: string;       // 复用现有 label
  styleHint: string;   // 进入 prompt 的风格描述
  fontFamily: string;  // 系统字体值或 Google Font 家族名
  textColor: string;
  shapeColor: string;
  brandColors: string[];
  chartExtensionColors: string[];
};
```

- 12 个预置逐个配色，`id` 与现有 `styleOptions.value` 一一对应，保证既有 `styleId` 链路和存量数据不受影响。
- `styleOptions` 保留但仅由 `brandPresets` 派生，避免两份数据漂移。

### 运行时统一类型

```ts
export type ResolvedBrand = {
  kind: 'preset' | 'custom';
  id: string;
  name: string;
  guidelines: BrandGuidelines;
  fonts: BrandFont[];
  defaultFont: BrandFont | null;
  brandColors: string[];
  chartExtensionColors: string[];
  textColor: string | null;
  shapeColor: string | null;
  mapAreaColor: string | null;
  mapBorderColor: string | null;
};
```

预置与自建统一解析成 `ResolvedBrand`，下游（选择器、应用逻辑、生成）只认这一个类型。

### 画布中的上传字体清单

Brand 与项目不保存关联，但只存 `fontFamily` 无法让重新打开的画布或匿名分享页定位上传字体文件。因此 `CanvasDocument` 增加最终样式资源清单（不是 Brand 关联）：

```ts
export type CanvasFontAsset = {
  family: string;
  faces: Array<{
    weight: number;
    style: 'normal' | 'italic';
    bucket: 'brand-fonts';
    storagePath: string;
  }>;
};

export type CanvasDocument = {
  // existing fields...
  fontAssets?: CanvasFontAsset[];
};
```

- 新增元素或应用 Brand 使用上传字体时，把该字体的 face 清单复制进 `fontAssets`，按 family 去重。
- 文档不保存 `brandId`；这份清单只描述实际已使用的字体资源。
- 删除 Brand 后数据库中的 Brand / font metadata 消失，但 Storage 字体文件保留，因此已有文档仍可按清单加载字体。

## UI

**所有界面文案一律英文**，与现有页面一致。下文引号内即最终文案。

### Brand 管理（画布左侧 `Brand` 面板内，无独立页面）

- 不设 `/brand` 路由与顶栏入口；管理与选择都在画布 `LeftToolPanel` 的 `Brand` 面板完成。
- 面板顶部是 `BrandPicker`，右侧并列 `New` 按钮创建个人 Brand。
- 面板中部为 specimen 预览：Brand 名称以其默认字体渲染、默认字体名、`Brand` / `Chart` 色块两行。
- 操作行：`Duplicate`（预置与个人均可）、`Delete`、`Save`；删除确认文案 `Delete "<name>"?`，不做引用检查。
- 复制（含从预置复制）会带上 Guidelines、颜色与字体库中的系统 / Google 字体；**上传字体不复制**（归属 Brand 独占，不做 Storage 对象拷贝）。源 Brand 含上传字体时提示 `Uploaded fonts were not copied.`；若默认字体正是上传字体，副本的默认字体置空。
- 个人 Brand 的编辑区为手风琴分区：`Guidelines` / `Fonts` / `Colors` / `Chart`，一次展开一个，默认展开 `Colors`。
- 分区之间**不画分隔线**；分区标题用 `#185abc`，与 `Inspector.module.css` 的分区标题同色。
- 预置 Brand 只读，显示 `Presets are read-only. Duplicate this brand to edit its fonts and colors.`。
- 名称必填（`Brand name`），其余可空。

### Guidelines 分区

- **只有一个 textarea**，不拆结构化字段；placeholder 引导用户写 industry / target audience / values / style。
- 编辑后写入 `guidelines.notes`；读取时用 `brandGuidelinesToText()` 把预置的结构化字段拍平展示，避免复制预置后有看不见的内容。
- Prompt 侧 `brandPrompt.ts` 仍按结构化字段序列化，兼容预置 Brand。

### Colors 分区

- 品牌色库（`Brand colors`）：单色添加复用现有 `ColorPickerPopover`（`allowGradient={false}`）+ `Add color`；另有 `Add preset palette` 一次加一组（同一份预置色组同时服务品牌色库与 Chart 扩展色）。
- 色块 hover 出现右上角 `×` 删除，避免和下面的"点选"色块混淆。
- `Default text color`、`Default shape color`：**不用下拉文字**，直接把品牌色库平铺成色块点选，选中打勾；首位是 `Not set` 斜杠块。
- Chart 扩展色：可单色添加、可加预置色组、可直接加库外新色（**不回写品牌色库**）。
- 三处均按添加顺序展示，无排序 UI；重复色值静默跳过。
- Chart 分区固定提示：`Charts use brand colors first, then these. Series beyond the palette fall back to generated colors.`

### Chart 分区

- 保留 `Series Colors` 设置；其下新增 `Map` 分组。
- `Map` 分组提供 `Fill color` 与 `Border color`，复用现有 `ColorPickerPopover`，允许选择任意纯色，不要求颜色已存在于品牌色库。
- 两项均可不设置；未设置时应用 Brand 不覆盖地图原有值。
- 保存到 `brands.map_area_color` / `brands.map_border_color`，运行时对应 `ResolvedBrand.mapAreaColor` / `ResolvedBrand.mapBorderColor`。
- 预置 Brand 首期两项均为 `null`；复制为个人 Brand 后可配置。

### Fonts 分区

- 字体列表点选即设为默认（选中显示 `Default` 标签），右侧删除。
- `Add from library` 复用现有 `FontFamilyPicker`（系统字体 + Google Fonts 搜索/分页），选中后按 `isCanvasSystemFont` 判定 `source`。
- 上传区**不用原生 file input**：隐藏 input + 自定义虚线拖放区（`Choose a font file`，支持拖拽），选中后显示文件名 + 大小 + 移除按钮。
- 家族名字段文案 `Font Family Name`；同一家族可传多个字重。
- 上传字体在管理侧归 Brand 独占；删除 Brand 时删除字体元数据，但保留 Storage 文件，保证已有画布和分享页继续显示。

### BrandPicker（Compose 与画布共用）

- 自定义弹层选择器（非原生 `select`），触发器显示品牌色块 + 名称 + chevron；弹层用 portal 定位，越界自动翻转/贴边。
- 弹层顶部两个 tab：`Presets` / `My brands`，与画布面板的 tab 样式一致（下划线高亮）。
- 列表每行：品牌色块、以该 Brand 默认字体渲染的名称、`字体 · N colors` 摘要、选中打勾。
- `variant='composer'` 为 Compose 工具条 chip（与 Layout/Pages 等控件同高同圆角）；`variant='panel'` 为画布面板整宽字段；`New` 放在选择器右侧，不在弹层内。

### Compose 选择器

- 现有 Style 下拉替换为 `BrandPicker`（composer 变体），placeholder `Brand`。
- **仍为必选**，未选时报错文案改为 `Select a brand before generating.`。
- 进入页面不预选；选中后随生成请求写入新建项目的 `brand_kind` / `brand_id`。
- 本地 Blank / 模板打开也会把当前选择写进 `WorkspaceProject.brandSelection`，首次 `persistProject` 落库。

### 画布 Brand 面板

- 左侧 `toolRail` 新增 `brand` 工具；未选中时 label `Brand`，选中后显示 Brand 名称并着色 `#185abc`。
- 面板内容：`BrandPicker`（panel 变体）、specimen 预览、`Apply to canvas`、管理操作与编辑分区。
- 打开项目时从 `projects.brand_kind` / `brand_id` 恢复选择。
- 切换 Brand **不改动画布**，只更新新元素默认值，并立刻 `updateProjectBrand` 写回项目。
- 有未保存改动时 `Apply to canvas` 禁用，提示 `Save your changes before applying them to the canvas.`。

## Behavior

### 新元素自动套用

作用范围：插入面板新建的元素、AI 新增的元素。**复制、粘贴、复制副本一律保留原样式**。

| 元素 | 规则 |
|------|------|
| Text | `color` = 文本默认色；`fontFamily` = 默认字体 |
| Shape | `isLineLikeShape()` 为真时改 `stroke`，否则改 `fill`，取 Shape 默认色；`text.color` = 文本默认色；`text.fontFamily` = 默认字体 |
| Chart | `palette` = 品牌色 + 扩展色（去重后）；`chartSettings` 中 `titleStyle` / `legendStyle` / `xAxisLabelStyle` / `yAxisLabelStyle` / `valueLabelStyle` 的 `fontFamily` = 默认字体；地图类图表额外按已配置项写入 `mapAreaColor` / `mapBorderColor`，其余颜色与样式不动 |
| Image / Icon 等 | 首期不受影响 |

新建元素的任一品牌项未配置时，保留元素已有的系统默认值；应用到已有画布时保留画布原值。

### 应用到当前设计

1. 点击后弹确认框，文案 `Applying this brand will restyle everything on the canvas. Continue?`，按钮 `Cancel` / `Apply`。
2. 确认后遍历**所有 slide** 的元素，按上表规则覆盖已有元素。
3. 未配置项保持画布原样（不改成系统默认，也不随机）。
4. 整次应用记为**一次** undo 步骤。
5. 过程中出错则整体回滚，不留部分修改。

### Chart 取色

`resolveChartPalette(brand, seriesCount)`：

1. 按顺序取品牌色库；
2. 不足则继续取 Chart 扩展色；
3. 仍不足则生成随机纯色补齐到 `seriesCount`。

随机色在写入 `ChartElement.palette` 时即固化，后续渲染不再变化。

### Map 品牌色

- 仅 `map`、`mapScatter`、`mapLines`、`mapPie` 四种地图类图表使用。
- `mapAreaColor` 写入 `ChartElement.chartSettings.mapAreaColor`，`mapBorderColor` 写入 `ChartElement.chartSettings.mapBorderColor`。
- 单项为 `null` 时保留图表当前值；不会回退为系统默认，也不会从品牌色库自动推导。
- 非地图图表不写入这两个字段，避免产生无效的隐藏设置。

### 生成侧

- `GenerateInput` 增加 `brand?: BrandPromptPayload`；`parseGenerateFormData` 从 FormData 读 `brand`（JSON 字符串）。
- 选预置 Brand 时继续发送 `styleId`，链路与现状完全一致。
- 选我的 Brand 时发送 `brand`，服务端据此构造品牌约束块，注入 `prompts.ts` / `layoutPrompts.ts` / `backgroundPrompt.ts`：
  - `styleLabelFor()` 回落顺序：预置 label → `brand.guidelines.style` → `null`。
  - 约束块含：行业、目标用户、价值观、风格、补充说明、默认字体名、品牌色列表、Chart 扩展色列表。
- **不做生成后处理**：不强制改写 AI 返回的 text color / shape fill / chart palette。

### Brand ↔ 项目关联

`projects` 表字段：

- `brand_kind text null check (brand_kind in ('preset','custom'))`
- `brand_id text null`（预置是 slug，自定义是 uuid，**无 FK**）
- 约束：两者同为 null，或同时非空

`src/lib/brandSelection.ts`：

```ts
parseBrandSelection(kind, id): BrandSelection | null
brandSelectionColumns(selection): { brand_kind, brand_id }
```

- **无全局 localStorage 缓存**；选择态跟项目走。
- 画布切换 Brand → `updateProjectBrand(projectId, selection)`。
- Compose 生成 → `/api/generate` 创建项目时写入 `brandKind` / `brandId`。
- 自定义 Brand 已删除：打开项目时静默清空选择，并写回项目列为 null。
- 画布文档本身仍不存 `brandId`。

## Custom font loading

`src/lib/brandFonts.ts`：

- `registerBrandFonts(fonts)`：把 Brand 或 `CanvasDocument.fontAssets` 中的上传字体 family 记入模块级注册表。
- `loadBrandFont(font)`：对每个 face 用 `new FontFace(family, url(...), { weight, style })` + `document.fonts.add()`，按 family+weight+style 去重缓存。
- `isBrandUploadedFont(face)`：供 `fonts.ts` 判定。

**必须同时修改 `src/lib/fonts.ts`**：

- `collectGoogleFontFaces()` 排除已注册的上传字体家族，否则 `preloadGoogleFonts()` 会去请求不存在的 Google 样式表，`ensureStylesheet()` reject 直接导致导出失败。
- `ensureCanvasTextFontsLoaded()` 在加载 Google 字体之前，先 `await` 上传字体的 FontFace 加载，保证 canvas2d 导出取到正确字形。

导出影响（遵循 `.cursor/rules/canvas-export-sync.mdc`）：

- PNG / JPEG / 缩略图：走 canvas2d，上述改动后正常。
- PPTX：只写字体名，不做栅格化、不提示（已确认）。
- 分享页：`brand-fonts` 为 public bucket，字体 URL 可直接加载；分享页从 `CanvasDocument.fontAssets` 注册并加载字体，不查询 Brand。

## Error handling

| Case | Behavior |
|------|----------|
| Compose 未选 Brand | 阻止生成，提示 `Select a brand before generating.` |
| 项目绑定的自定义 Brand 已删除 | 静默清空项目 brand 字段，回到未选择状态 |
| 字体文件超限 / 格式不支持 | 单个文件失败并说明原因，不影响该 Brand 已有字体 |
| 字体上传中断 | 已上传的 face 保留，列表中标出缺失字重 |
| 上传字体加载失败（网络/文件损坏） | 浏览器按 CSS 回退栈渲染，不阻塞画布与导出 |
| 「应用到当前设计」过程中出错 | 整体回滚到应用前文档，提示失败 |
| 添加重复色值 | 静默跳过 + toast 提示，不算错误 |
| 删除 Brand | 一次确认后物理删除 Brand 与 `brand_fonts` 行；不检查任何项目引用，不删除 Storage 字体文件 |
| 删除 Brand 后已有画布仍引用其上传字体 | 继续通过 `CanvasDocument.fontAssets` 中的 Storage 路径加载；不修改画布 |

## Testing

- `brandModel`：颜色规范化与去重；`resolveChartPalette` 的品牌色 → 扩展色 → 随机色顺序与长度；空 Brand 回落。
- `brandPresets`：12 个预置 id 与 `styleOptions.value` 完全一致；每个预置四项配置齐全。
- `brandApply`：新元素套用（Text / Shape fill / 线条类 stroke / Shape 内文字 / Chart palette 与 chartSettings 字体）；四种地图图表按已配置项套用 Map 填充色和边框色，非地图图表不写 Map 字段，未配置项保持原样；上传字体 face 写入 `CanvasDocument.fontAssets`；整档应用覆盖全部 slide；复制粘贴不套用。
- `brandSelection`：读写、跨页共享、指向已删除 Brand 时清除。
- `fonts`：已注册上传字体不进入 `collectGoogleFontFaces`（回归测试，防导出抛错）；`ensureCanvasTextFontsLoaded` 会先加载上传字体。
- `parseGenerateFormData`：`brand` JSON 解析与缺省；非法 JSON 不致崩。
- prompts：选预置时 styleLabel 与现状一致；选我的 Brand 时约束块含 guidelines/字体/颜色，且 styleLabel 回落到 `guidelines.style`。
- migration：两张表的 RLS 策略、`brand-fonts` bucket 与 storage 策略；`brands` 的 Map 两个可空颜色列可读写。

## Out of scope

- Logo、图片/图形素材库、Brand 模板、Brand Voice。
- 团队共享、成员权限、Brand Controls 式强制管控、设计审批。
- 从网站或 PDF 自动提取品牌（Canva Brand Kit Builder 式能力）。
- `brand-fonts` 孤儿文件回收或定时清理。
- 渐变品牌色、多套命名 Chart 色组、颜色排序。
- 除 Map 填充色与边框色外，图表背景 / 图例 / 坐标轴 / 网格线等样式的品牌化。
- 生成结果的品牌后处理与合规校验。
- PPTX 上传字体嵌入或栅格化。
- 项目与 Brand 的持久绑定、Brand 修改回溯已有项目。

## Self-review notes

- 无 TBD。所有早期结论与后续修订的冲突已就地改写：Compose 从「非必选」改为**必选**；预置 Brand 从「纯提示词标签」改为**配置完整**。
- 「不做语义字体角色」与画布数据模型一致——`TextElement.role` 只在 AI 生成路径出现，用户手建文本没有 role，按角色映射字体会建立在不存在的结构上。
- 生成侧只做 prompt 约束、画布侧才强制套用，两者边界明确，不会互相覆盖。
- Chart 扩展色的新增颜色不回写品牌色库，而文本/Shape 默认色必须来自品牌色库——两条规则不冲突，方向不同。
- Map 填充色与边框色是独立的可空品牌设置，只作用于四种地图类图表；未设置与非地图图表均保持原值。
- 上传字体最大的实现风险是 `fonts.ts` 默认把非系统字体当 Google Font，已在 Custom font loading 中写明必须改的两个函数及其后果。
- 范围限定在 Guidelines / Fonts / Colors / Chart 四块与两个入口，可用一份实现计划覆盖，无需拆分。
