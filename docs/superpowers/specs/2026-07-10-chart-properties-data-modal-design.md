# Chart Properties + Data Table Modal Design

**Date:** 2026-07-10  
**Author:** Mike  
**Status:** Approved for planning

## Problem

Chart 的 Properties 面板把数据编辑、图表设置挤在同一块内联表单里，窄侧栏体验差，也无法支持附图级别的表格操作（列格式、插删列、排序、右键菜单）。需要把「配数据」和「配图表」拆开。

## Goals

1. Chart Properties 分成三块：配置数据入口 → Chart 基本设置 → Size & Position
2. 「配置数据」打开独立弹框，按附图做完整表格编辑体验
3. 保持现有 `ChartData`（`xAxis + series`）模型，不引入自由列映射
4. 弹框内编辑为草稿；确认后写回，取消丢弃

## Non-Goals

- 自由表格 + 标签/数值列映射（附图左侧「图表设置」那套）
- 弹框内嵌图表预览 / 图表类型切换
- 第三方 spreadsheet 库
- 弹框内撤销栈（取消即整表回滚）
- 改非 chart 元素的 Properties

## Decisions (locked)

| Topic | Choice |
| --- | --- |
| 基本设置位置 | Properties 中间段；弹框只做表格 |
| 表格能力 | 完整附图版（右键菜单、列格式、排序、插删列） |
| 数据模型 | 保持 `xAxis + series`；列1=分类，列2+=series |
| 写回时机 | 确认后生效；取消丢弃 |
| 实现路径 | 自研 modal + 网格 + 右键菜单 |

## UI Structure

### Properties panel (chart selected)

```
┌─────────────────────────┐
│ 1. Data                 │
│   [ 配置数据 ]          │  → opens modal
├─────────────────────────┤
│ 2. Chart Settings       │
│   Title                 │
│   Chart Type            │
│   Metric Name (single)  │
│   Series names (multi)  │
│   Palette               │
├─────────────────────────┤
│ 3. Size & Position      │  ← existing FrameInspector
│   x y w h rotation layer│
└─────────────────────────┘
```

- 去掉现有内联 `chartDataEditor` 行列编辑
- 多 series 时隐藏 Metric Name，保留 Series N 名称字段（与现逻辑一致；表头也可改名，完成时写回）
- `FrameInspector` 不变

### Data table modal

- 居中遮罩弹框，标题「编辑数据表格」
- 右上角：**取消** / **完成**
- 关闭方式：取消、Esc、点击遮罩 → 丢弃草稿
- 表格：行号列 + 列类型头（`abc` / `123`）+ 表头行 + 数据行
- 选中列高亮（浅紫底 + 紫边），对齐附图
- 右键菜单（列头或选中列）：
  - 复制 ⌘C / 粘贴 ⌘V / 清除所选
  - 设置列格式（文本 / 数字）
  - 在前面插入一列 / 在后面插入一列 / 删除 N 列
  - 按 A-Z 排序 / 按 Z-A 排序

## Data Model

### Existing (unchanged)

```ts
type ChartData = {
  xAxis: string[];
  series: ChartSeries[]; // { name: string; data: number[] }
};
```

### Draft (modal-local)

```ts
type ColumnFormat = 'text' | 'number';

type TableColumn = {
  id: string;
  name: string;
  format: ColumnFormat;
};

type TableDraft = {
  columns: TableColumn[]; // [0]=category, [1..]=series
  rows: string[][];       // edit as strings; parse on commit
};
```

### Mapping

| Draft | ChartData |
| --- | --- |
| `columns[0].name` | 仅 UI 展示（默认可用「Category」/首行语义），不写入模型 |
| `columns[0]` 各行 | `xAxis[i]` |
| `columns[j>0].name` | `series[j-1].name` |
| `columns[j>0]` 各行 | `series[j-1].data[i]`（`parseFloat`，失败为 `0`） |

单 series 完成写回时同步 `seriesLabel = series[0].name`。

## Data Flow

```
Open modal
  ChartData ──toDraft──▶ TableDraft (React state)
                              │
                    edit / context menu (draft only)
                              │
              ┌───────────────┴───────────────┐
           Cancel / Esc                    Done
              │                               │
           discard                 draft ──fromDraft──▶ ChartData
                                              │
                                         onChange({ data, seriesLabel? })
                                              │
                                         canvas updates
```

## Components

| Unit | Change |
| --- | --- |
| `ElementInspector` | Chart 分支：配置数据按钮 + Chart Settings；移除内联数据表 |
| `ChartDataTableModal` (new) | 遮罩、工具栏、网格、选区、右键菜单 |
| `chartTableDraft.ts` (new) | `toDraft` / `fromDraft`；插删列/行、排序、清选区、粘贴 TSV |
| `FrameInspector` | 无改动 |
| `CanvasPage` | 如需，仅传递既有 `onChange`；可不新增 chart 专用回调 |

样式跟现有 `Inspector.module.css` / 画布弹层风格，不引入新设计体系。

## Interaction Rules

1. **下限**：至少 1 数据行、至少 1 个数值列（`columns.length >= 2`）。触底时禁用「删除列/行」。
2. **列格式**：分类列（index 0）固定 `text`，「设置列格式」对该列禁用。数值列可在 `text` / `number` 间切换；写回时仅数值列（index ≥ 1）做 `Number.parseFloat`，`NaN → 0`。
3. **选区**：第一版以**单列选中**为主（点列头高亮整列）；单元格可单击编辑。右键菜单作用于当前选中列。不做多列框选。
4. **排序**：按当前选中列对整表数据行重排（表头行不动）。
5. **粘贴**：解析 TSV，从锚点填入；可向下扩展行；**不**因粘贴自动扩展列（避免误加 series）。超出列宽的部分丢弃。
6. **复制**：选区导出为 TSV 到 clipboard。
7. **清除所选**：选中列的数据单元格置空（不含表头）。
8. **插入/删除列**：新列默认 `format: 'number'`，名称 `Series N`。禁止在分类列前插入；禁止删除分类列。对分类列仅允许「在后面插入一列」。数值列可前/后插入；删到只剩 1 个数值列时禁用删除。
9. **无撤销栈**：取消关闭 = 丢弃全部草稿。

## Error / Edge Handling

- 空表头名称：写回时用 `Series ${i}` / 分类列忽略
- 行数与 series 长度不一致：`fromDraft` 按 `rows.length` 对齐，缺值补 `0`
- 打开时 `series` 为空：生成一列默认数值列 + 一行空数据
- 弹框打开期间若外部选中元素变化：关闭弹框并丢弃草稿（避免写错 element）

## Testing

- `chartTableDraft` 单测：`toDraft`/`fromDraft` 往返；插删列下限；排序；TSV 粘贴不扩列；number parse
- 手动：Properties 三块布局；打开/完成/取消；右键菜单各项；单/多 series；完成后面布 chart 更新

## Out of scope follow-ups

- 列映射 UI（标签列 / 数值列下拉）
- 弹框内 live chart preview
- 行级右键（插删行）若附图未强调，第一版可用工具条或列菜单旁的简单「+ 行」；若实现成本低可一并做「在下方插入行 / 删除行」，但不阻塞主路径
