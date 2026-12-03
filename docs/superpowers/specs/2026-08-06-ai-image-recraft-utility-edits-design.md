# AI Image Edit: Recraft Utility Actions Design

**Date:** 2026-08-06  
**Author:** Mike  
**Status:** Approved for planning

## Goal

在 AI Image 的 Edit 面板增加三个 Recraft 原生工具，与现有 Enhance / Expand / Restyle 一起凑成 6 个 action，便于 2×3 排列：

```text
Enhance     Expand     Restyle
Remove BG   To SVG     Upscale
```

后三项**不走 AI Gateway**，直接调用 Recraft 官方 REST API（`RECRAFT_API_TOKEN`）。

## Background

- 现有 edit（Enhance / Expand / Restyle）经 `/api/assets/generate` + AI Gateway + GPT Image。
- 类型里已有 `vectorize`，但 UI 与 API 因 Gateway Recraft image-input 404 被关掉。
- Recraft 官方文档提供独立工具端点（非 generation model）：
  - `POST /v1/images/removeBackground` — $0.01
  - `POST /v1/images/vectorize` — $0.01
  - `POST /v1/images/crispUpscale` — $0.004
- Auth：`Authorization: Bearer RECRAFT_API_TOKEN`
- 请求可用 JSON（`image_url` 可为 URL 或 data URL）或 multipart `file`；响应 `url` 或 `b64_json`。

## Decisions (confirmed)

1. **Approach:** 扩展现有 `/api/assets/generate`，按 action 分支；不新建独立路由；不把 key 暴露到前端。
2. **Env:** `RECRAFT_API_TOKEN`（写入 `.env.example`；本地/Vercel 由运维填值）。
3. **Labels:** Remove BG / To SVG / Upscale（内部值 `remove_bg` / `vectorize` / `upscale`）。
4. **UX:** 选中后三项时隐藏 prompt（及 Quality/Ratio/Style）；仍需点 Apply。
5. **Credits:** 新类型 `image_utility: 5`（与 `image_edit: 40` 分开）。
6. **Upscale** = Recraft **Crisp** upscale（不改内容的清晰放大），不是 Creative upscale。

## Architecture

```text
AiImageEditForm
  → generateUserAsset({ mode:'edit', action, referenceImages })
    → POST /api/assets/generate
         ├─ enhance | expand | restyle
         │    → AI Gateway（现状）
         │    → withCredits({ type: 'image_edit' })  // 40
         └─ remove_bg | vectorize | upscale
              → src/lib/generation/recraftNative.ts
              → https://external.api.recraft.ai/v1/images/{…}
              → withCredits({ type: 'image_utility' })  // 5
              → uploadUserAsset → 与现有相同的 GeneratedUserAsset 形状
```

### Action mapping

| UI label   | Internal action | Recraft path               | Accepted input          | Output mediaType |
|------------|-----------------|----------------------------|-------------------------|------------------|
| Remove BG  | `remove_bg`     | `/images/removeBackground` | PNG/JPG/WEBP/SVG        | sniff bytes      |
| To SVG     | `vectorize`     | `/images/vectorize`        | PNG/JPG/WEBP            | `image/svg+xml`  |
| Upscale    | `upscale`       | `/images/crispUpscale`     | PNG/JPG/WEBP            | sniff bytes      |

> 注：内部用 `upscale` 而非 `crisp_upscale`，与短 UI 文案一致；实现注释标明对应 crispUpscale。  
> 保留并启用既有 `vectorize` 值；删除 generate 路由里「Gateway unsupported」硬拒绝。
> Remove BG 的 SVG 输入会返回 SVG，禁止把结果固定标记为 PNG；所有响应最终按字节嗅探 media type。

## UI / Interaction

文件：`AiImageEditForm.tsx` + `AiImageEditForm.module.css`（`actionRow` 已是 `repeat(3)`，6 按钮自然 2×3）。

1. `AI_IMAGE_EDIT_ACTIONS` 扩展为 6 项（去掉对 `vectorize` 的 Exclude）；新增 `remove_bg`、`upscale` 到 `AiImageEditAction`。
2. `isRecraftUtilityAction(action)` 定义在 `aiImageOptions.ts`（UI + API 共用）— true 时隐藏 textarea / Quality / Ratio / Style。
3. Apply 可用条件：有 source，且（有 action **或** 有 prompt）。Utility 无 prompt 也可 Apply。
4. Title hints：
   - Remove BG → Transparent cutout
   - To SVG → Raster → SVG
   - Upscale → Crisp upscale (sharper, same content)
5. 输入为 SVG 时，To SVG / Upscale 禁用并用 title 说明只接受 raster；Remove BG 可用。
6. `appendEditVersion` 增加可选 `label` 参数；utility 成功后传入 Remove BG / To SVG / Upscale，普通编辑保持 `Edit N`。

## Server

### `src/lib/generation/recraftNative.ts`（新）

- `RECRAFT_API_BASE = 'https://external.api.recraft.ai/v1'`
- `runRecraftUtility({ action, imageUrl })`（仅 API 客户端；utility 判定用 `aiImageOptions`）：
  - 缺 token → throw 明确错误
  - JSON POST：`{ image_url, response_format: 'b64_json' }`
  - 兼容解析 `image.b64_json`、`image.url` 中的 data URL / 原始 base64、以及 HTTP(S) URL
  - 返回 `{ base64, mediaType }`，所有 action 最终通过 `imageGen.resolveMediaType` 按字节嗅探
- Recraft 文档对 `b64_json` 的响应字段描述与示例不一致，因此响应 parser 必须覆盖上述三种形态，并用 mock 测试固定行为。

### `server/api/assets/generate.post.ts`

Edit 分支：

```
if (isRecraftUtilityAction(action)) {
  // require reference image; prompt optional / ignored
  withCredits({ type: 'image_utility', run: async () => {
    const imageUrl = dataUrl ?? publicUrl from reference
    const result = await runRecraftUtility({ action, imageUrl })
    return uploadUserAsset(...)
  }})
  return
}
// else existing Gateway path
```

- 删除 `action === 'vectorize'` 的 UNSUPPORTED 早退。
- Utility 不调用 `buildAiImageEditPrompt` / `generateImageAsset`。
- `prompt` 字段入库可用短标签（如 `Remove BG`）便于资产列表展示。

### Credits

`api/_lib/credits.ts`：

- `AI_REQUEST_TYPES` += `'image_utility'`
- `CREDIT_COSTS.image_utility = 5`
- `creditsStore.ts` 的 `AiRequestType` 同步新增该值
- `CreditsBadge.tsx` 的 `COST_LABELS` / `COST_ORDER` 增加 `Image utility`
- `CreditHistoryModal.tsx` 的 `TYPE_LABELS` 增加 `Image utility`
- 新增 Supabase migration，替换 `ai_request_logs_request_type_check`，允许 `image_utility`
- 同步 credits 单元测试；数据库 CHECK 不更新会导致每次 utility 请求的日志写入失败

### Env

`.env.example`:

```
RECRAFT_API_TOKEN=
```

## Error handling

| Case | Behavior |
|------|----------|
| Missing `RECRAFT_API_TOKEN` | 500，message 说明配置缺失 |
| No source image | 400 `NO_INPUT` |
| Recraft 4xx/5xx | throw → `withCredits` 退款 → 500 `IMAGE_FAILED` + 可读 message |
| Invalid / oversized source | 沿用现有 reference 校验（10MB 等）；Recraft 另有 256px 最小边等限制，透传其错误文案 |

## Testing

- `aiImageOptions`：actions 列表含三项；`isRecraftUtilityAction`；`isAiImageEditAction` 覆盖新值
- `recraftNative`：action→path 映射；三种响应形态；SVG/PNG 字节嗅探；缺 token抛错（mock fetch）
- `credits`：`image_utility === 5`
- migration：CHECK 约束包含 `image_utility`
- `AiImagePanel.editUi` / form 源码测试：6 文案、utility 隐藏 prompt、SVG 时禁用 To SVG / Upscale
- `aiImageEditHistory`：自定义 utility label 与普通 `Edit N` 均正确
- 删除或改写「vectorize unavailable」相关断言
- 在配置真实 `RECRAFT_API_TOKEN` 的环境运行一次 opt-in smoke test，分别确认三个端点的实际响应形态和 media type；默认测试套件不消耗 API units。

## Out of scope

- Creative upscale、Replace / Generate background、Erase region
- 改变 Gateway 文生图 SVG（`vector_illustration`）路径
- 前端直连 Recraft
- 调整 Enhance/Expand/Restyle 的 40-credit 定价

## Self-review notes

- 无 TBD；action 内部命名与 UI 短名已固定。
- Gateway 路径与 Recraft 原生路径在同一 handler 分支，互不 remap 到 `recraft/*-vector` Gateway slug。
- Utility 分支必须在 Gateway model / reference-cap 校验之前完成并 return，避免误入 Gateway 逻辑。
- Credits 同时覆盖 TypeScript 枚举、显示标签与数据库 CHECK 约束。
- Remove BG 支持 SVG 输入并保留 SVG 输出；To SVG / Upscale 只接受 raster。
- 范围限于三个 utility + credits + UI；不拆第二份 spec。
