# Brand Map Colors Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在 Brand 的 Chart 设置中持久化 Map 填充色和边框色，并仅将已设置的颜色应用到地图类图表。

**Architecture:** 在 `ResolvedBrand` / `BrandDraft` 中增加两个可空颜色字段，并通过 `brands` 表的独立可空列持久化。Brand UI 复用 `ColorPickerPopover` 提供可清空的单色设置；`brandApply` 仅对四种地图图表写入对应 `chartSettings` 字段。

**Tech Stack:** React 19、TypeScript、Vitest、Supabase PostgreSQL、CSS Modules

---

### Task 1: 扩展 Brand 数据模型与持久化

**Files:**
- Modify: `src/lib/brandModel.ts`
- Modify: `src/lib/brandStore.ts`
- Modify: `src/data/brandPresets.ts`
- Modify: `src/lib/brandStore.test.ts`
- Create: `supabase/migrations/202608070004_add_brand_map_colors.sql`

- [ ] **Step 1: 写失败测试**

在 `buildDuplicateBrandDraft` 测试中给 `baseBrand` 增加：

```ts
mapAreaColor: '#e8eef8',
mapBorderColor: '#9aadc8',
```

并断言：

```ts
expect(duplicate.mapAreaColor).toBe('#e8eef8');
expect(duplicate.mapBorderColor).toBe('#9aadc8');
```

- [ ] **Step 2: 验证测试失败**

Run: `npm test -- src/lib/brandStore.test.ts`

Expected: FAIL，副本草稿缺少两个 Map 字段。

- [ ] **Step 3: 实现类型与存储映射**

给 `ResolvedBrand` 和 `BrandDraft` 增加：

```ts
mapAreaColor: string | null;
mapBorderColor: string | null;
```

`BrandRow` / `BRAND_SELECT` / `mapBrandRow` / `rowFromDraft` 分别映射 `map_area_color` 和 `map_border_color`，非空值通过 `normalizeBrandColor`。`buildDuplicateBrandDraft` 原样复制两个字段；所有预置 Brand 将两项设为 `null`。

新增迁移：

```sql
-- Brand defaults for map chart regions.
-- Author: Mike

alter table public.brands
  add column if not exists map_area_color text,
  add column if not exists map_border_color text;
```

- [ ] **Step 4: 验证模型测试通过**

Run: `npm test -- src/lib/brandStore.test.ts src/lib/brandModel.test.ts src/data/brandPresets.test.ts`

Expected: PASS。

### Task 2: 将 Map 颜色应用到地图图表

**Files:**
- Modify: `src/lib/brandApply.ts`
- Modify: `src/lib/brandApply.test.ts`

- [ ] **Step 1: 写失败测试**

构造 `map` 图表并断言应用后：

```ts
expect(applied.chartSettings).toMatchObject({
  mapAreaColor: '#e8eef8',
  mapBorderColor: '#9aadc8',
});
```

再构造普通 `bar` 图表，断言其 `chartSettings` 不新增这两个字段；将 Brand 两项设为 `null` 时，断言地图已有颜色保持不变。

- [ ] **Step 2: 验证测试失败**

Run: `npm test -- src/lib/brandApply.test.ts`

Expected: FAIL，地图图表尚未写入 Brand Map 颜色。

- [ ] **Step 3: 实现最小应用逻辑**

在 `brandApply.ts` 中定义地图类型集合：

```ts
const MAP_CHART_KINDS = new Set(['map', 'mapScatter', 'mapLines', 'mapPie']);
```

`applyChartBrand` 仅当 `MAP_CHART_KINDS.has(chart.chartType)` 时，把非空的 `brand.mapAreaColor` / `brand.mapBorderColor` 合并进 `chartSettings`；空值不写入。

- [ ] **Step 4: 验证应用测试通过**

Run: `npm test -- src/lib/brandApply.test.ts`

Expected: PASS。

### Task 3: 增加 Chart > Map 编辑控件

**Files:**
- Modify: `src/components/canvas/BrandEditor.tsx`
- Modify: `src/components/canvas/BrandEditor.module.css`
- Modify: `src/components/canvas/BrandPanel.tsx`
- Modify: `src/components/canvas/BrandPanel.test.tsx`

- [ ] **Step 1: 写失败 UI 契约测试**

在 `BrandPanel.test.tsx` 断言 `BrandEditor` 包含 `Map`、`Fill color`、`Border color`，并且两个设置均复用 `ColorPickerPopover`，不出现 `type="color"`。

- [ ] **Step 2: 验证测试失败**

Run: `npm test -- src/components/canvas/BrandPanel.test.tsx`

Expected: FAIL，UI 尚无 Map 设置。

- [ ] **Step 3: 实现单色字段与草稿同步**

在 `BrandPanel` 的 `draftFromBrand` / `emptyDraft` 中同步两个字段。在 `BrandEditor` 内新增可清空的 `MapColorField`，用现有 `ColorPickerPopover`、色块尺寸和字段标签语言；在 Chart section 的 Series Colors 之后渲染：

```tsx
<div className={styles.subgroup}>
  <span className={styles.subgroupTitle}>Map</span>
  <div className={styles.mapColorRow}>
    <MapColorField label="Fill color" ... />
    <MapColorField label="Border color" ... />
  </div>
</div>
```

颜色提交时更新草稿；清空按钮写入 `null`。CSS 只使用直接子级选择器，避免影响 picker 内部元素。

- [ ] **Step 4: 验证 UI 测试通过**

Run: `npm test -- src/components/canvas/BrandPanel.test.tsx`

Expected: PASS。

### Task 4: 回归验证

**Files:**
- Verify only

- [ ] **Step 1: 检查编辑文件诊断**

对全部修改的 TypeScript / TSX / CSS 文件运行 IDE lints，修复本次引入的问题。

- [ ] **Step 2: 运行相关测试**

Run:

```bash
npm test -- src/lib/brandStore.test.ts src/lib/brandModel.test.ts src/data/brandPresets.test.ts src/lib/brandApply.test.ts src/components/canvas/BrandPanel.test.tsx
```

Expected: PASS。

- [ ] **Step 3: 运行构建**

Run: `npm run build`

Expected: TypeScript、Vite build 与 prerender 全部成功。
