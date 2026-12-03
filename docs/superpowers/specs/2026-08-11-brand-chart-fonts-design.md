# Brand Chart Fonts Design

**Date:** 2026-08-11  
**Author:** Mike  
**Status:** Implemented

## Goal

在 Brand → Chart 设置中增加五个可选字体：Title、Value labels、X axis、Y axis、Legend。使用现有 `FontFamilyPicker`，持久化 CSS `fontFamily` 字符串，并在 Apply Brand / 新建图表时按角色写入对应 `chartSettings.*Style.fontFamily`。

## Background

- Brand Chart 区目前只有 Series Colors 与 Map 色（`BrandEditor` Chart section）。
- `brandApply.applyChartBrand` 已有 `CHART_TEXT_STYLE_KEYS`：`titleStyle`、`legendStyle`、`xAxisLabelStyle`、`yAxisLabelStyle`、`valueLabelStyle`；当前一律写入 `brand.defaultFont.value`。
- 图表 Properties 已用 `FontFamilyPicker` 编辑上述角色的 `fontFamily`（见 `ChartSettingsFields`）。
- Brand 侧 Default Font 仍服务文本 / shape 文字；图表改为「专项优先 + Default Font 兜底」。

## Decisions (confirmed)

1. **五个角色**：Title、Value labels、X axis、Y axis、Legend，与现有 `CHART_TEXT_STYLE_KEYS` 一一对应。
2. **存储 CSS 字符串**，不必先加入 Brand Fonts 库；不存 font id。
3. **解析优先级**：`chartFonts[role] ?? defaultFont?.value`；有结果才写该角色的 `fontFamily`；两者都没有则不改该角色。
4. **未设专项 ≠ 清空图表字体**：Clear 只清除 Brand 上的专项覆盖，Apply 时回退到 Default Font（若有）。
5. **持久化**：`brands.chart_fonts jsonb not null default '{}'::jsonb`（单列对象，不做五列）。
6. **预置 Brand**：`chartFonts: {}`。
7. **不做**：字号 / 字重 / 颜色；Compose prompt 强制注入图表字体；自动把选中字体加入 Brand Fonts。
8. **上传字体 / fontAssets**：本期 Apply 仍只对 `defaultFont` 调用现有 `upsertCanvasFontAsset`。专项 `chartFonts` 只写 CSS 字符串，不额外同步 `fontAssets`。Google / 系统字体按现有画布预载路径工作；纯上传字体若未同时作为 Default Font 或未进文档 `fontAssets`，可能无法加载——接受与 Properties 相同限制，不单开同步。

## Architecture

```text
ResolvedBrand.chartFonts  ──► BrandEditor (Typography) ──► brandStore (chart_fonts)
         │
         └─► brandApply.applyChartBrand
                resolve(role) = chartFonts[role] ?? defaultFont?.value
                有值 → chartSettings[styleKey].fontFamily = value
```

### 角色映射

| UI 标签 | `chartFonts` key | `chartSettings` key |
|---|---|---|
| Title | `title` | `titleStyle` |
| Value labels | `valueLabel` | `valueLabelStyle` |
| X axis | `xAxis` | `xAxisLabelStyle` |
| Y axis | `yAxis` | `yAxisLabelStyle` |
| Legend | `legend` | `legendStyle` |

## Data model

### TypeScript

```ts
export type BrandChartFontRole =
  | 'title'
  | 'valueLabel'
  | 'xAxis'
  | 'yAxis'
  | 'legend';

export type BrandChartFonts = Partial<Record<BrandChartFontRole, string>>;

// ResolvedBrand / BrandDraft 增加：
chartFonts: BrandChartFonts;
```

规范化：只保留非空 trim 后的字符串；未知 key 丢弃；值不做 Google/系统校验（与图表 Properties 一致）。

### SQL

```sql
-- Brand chart role fontFamily overrides (CSS strings).
-- Author: Mike

alter table public.brands
  add column if not exists chart_fonts jsonb not null default '{}'::jsonb;
```

`brandStore`：`BRAND_SELECT` / `mapBrandRow` / `rowFromDraft` / `buildDuplicateBrandDraft` 读写 `chart_fonts`。

## UI

位置：`BrandEditor` → Chart section → Series Colors 说明文字之后、Map subgroup 之前，增加 **Typography** subgroup，复用现有 `.subgroup` / `.subgroupTitle`。

每个角色一行：

- 标签（Title / Value labels / X axis / Y axis / Legend）
- `FontFamilyPicker`（`compact`，传入当前 brand 的 `fonts` 作为 `brandFonts`）
- Clear 控件：清除该角色专项值（回到未设；trigger 展示可回退到 Default Font 预览文案，但不写入 draft）

未设时 picker `value`：用于展示可用 `defaultFont?.value` 或 `defaultCanvasFontFamily()`，但 `onChange` 前视为 unset；仅用户主动选择后才写入 `chartFonts[role]`。Clear 后恢复 unset。

Chart section summary：在现有 colors / map 逻辑上，若 `Object.keys(chartFonts).length > 0` 也视为已设置（可显示 `Set` 或具体数量）。

## Apply behavior

改写 `applyChartBrand`：

```ts
for (const { role, styleKey } of CHART_FONT_ROLES) {
  const fontFamily = brand.chartFonts[role] ?? brand.defaultFont?.value;
  if (!fontFamily) continue;
  chartSettings = chartSettings ?? { ... };
  chartSettings[styleKey] = {
    ...(chartSettings[styleKey] ?? {}),
    fontFamily,
  };
}
```

`applyBrandToDocument` 的 `upsertCanvasFontAsset(defaultFont)` 保持不变。不对本期五个字符串做额外 fontAssets 同步。

新建图表路径已走 `applyBrandToNewElement` → `applyChartBrand`，无需旁路。

## Testing

- `brandStore` / draft：读写 `chartFonts`、duplicate 拷贝、空对象默认。
- `brandApply`：
  - 仅 defaultFont → 五角色都写入 defaultFont（与现行为一致）。
  - 仅某角色 chartFonts → 只改该角色；其余有 defaultFont 则用 default，否则不动。
  - chartFonts + defaultFont → 专项覆盖对应角色，其余用 default。
  - 两者皆无 → 不写任何 `*Style.fontFamily`。
- `BrandEditor` / panel 合约：Chart 区出现 Typography 与 `FontFamilyPicker`（沿用现有 source 断言风格即可）。

## Out of scope

- Logo / 全站字体角色体系
- 图表字号、颜色进 Brand
- AI Compose 根据 chartFonts 改 prompt
- 自动把 picker 选择加入 `brand_fonts` 表
