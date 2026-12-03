# AI Prompt Optimize Design

**Date:** 2026-08-10  
**Author:** Mike  
**Status:** Draft for review

## Goal

在 AI Image 的 `Generation` 与 `SVG` 两个 tab 的 prompt 输入框右下角增加「AI 优化提示词」按钮。用户点击后，用 `openai/gpt-5.6-terra` 把当前草稿改写成更适合下游生图/矢量生成的提示词，并直接替换输入框内容。每次成功调用扣 **2** 积分。

## Background

- Generation / SVG 已有独立 prompt textarea，上限目前是 2000 字符。
- 画布文字助手走 `text_rewrite`（1 积分）+ `/api/text/rewrite`，业务与文生图提示词优化无关，不复用该计费类型。
- AI 请求统一经 AI Gateway + `withCredits`；失败退款语义已存在。

## Confirmed decisions

1. **入口：** 仅 `Generation` 与 `SVG` 的 prompt 输入框；`Editing` 不加。
2. **交互：** 点击后 loading；优化期间禁用对应的 Generate 按钮；成功则**直接替换**输入框内容；失败在面板原有 error 区展示。不做预览确认、不做 undo。
3. **按钮：** 输入框右下角，黄白背景，小魔法棒图标（`lucide` `WandSparkles`）。
4. **字符限制：** 用户输入最少 3、最多 3000 字符。Generation / SVG 的 prompt `maxLength`、客户端生成按钮和服务端校验同步为 **3–3000**。
5. **输出：** `maxOutputTokens: 2000` 是防止模型输出过长的硬上限；系统提示词同时要求结果不超过 3000 字符。服务端对返回文本 trim，并以 3000 字符做最终兜底。
6. **模型：** 固定 `openai/gpt-5.6-terra`，`generateText`，`maxRetries: 0`。不暴露模型选择。
7. **场景：** body 带 `kind: 'image' | 'svg'`，系统提示词区分位图文生图 vs 矢量插画/图标；不附带 model、ratio 等其它控件状态。
8. **积分：** 新建 `prompt_optimize`，每次 **2** credits；失败沿用 `withCredits` 退款。
9. **API：** 独立 `POST /api/assets/optimize-prompt`，不挂到 generate / generate-svg。
10. **UI 结构：** 抽出共享 `AiPromptField`，避免 Generation / SVG 各写一份按钮与定位样式。

## Architecture

```text
AiImagePanel / AiSvgPanel
  └─ AiPromptField (textarea + optimize button)
       └─ optimizeUserPrompt({ prompt, kind })
            └─ POST /api/assets/optimize-prompt
                 ├─ withCredits(type: 'prompt_optimize', cost: 2)
                 └─ optimizePrompt() → generateText(openai/gpt-5.6-terra)
```

## API

### `POST /api/assets/optimize-prompt`

**Auth：** 与其它 AI 资产接口相同。

**Request：**

```ts
{
  prompt: string;
  kind: 'image' | 'svg';
}
```

**Validation：**

| 条件 | 结果 |
|------|------|
| `kind` 不是 `image` / `svg` | 400 |
| `prompt.trim().length < 3` | 400 |
| `prompt.trim().length > 3000` | 400 |

**Success `200`：**

```ts
{ prompt: string }
```

响应带现有 credits header；客户端 `applyCreditsHeader`。

**Errors：** 402 积分不足；502/503 Gateway 失败；沿用现有 `GenerationError` / `insufficientCreditsResponse` 模式。

## Model call

`src/lib/generation/promptOptimize.ts`：

- `generateText({ model: 'openai/gpt-5.6-terra', system, prompt, maxOutputTokens: 2000, maxRetries: 0, abortSignal })`
- 需 Gateway 凭证（`hasGatewayCredentials`），缺失时 503
- 超时沿用项目 LLM timeout 惯例（与 text rewrite 同类，可用 `LLM_TIMEOUT_MS`）
- 只要 `result.text.trim()` 非空即为成功，包括 `finishReason === 'length'`；达到 token 上限不属于失败，也不退款
- 返回文本超过 3000 字符时，服务端截取前 3000 字符作为防御性兜底

### System prompt requirements

系统提示词必须明确：

1. 角色是**提示词专家**，按文生图美学要求写可直接用于生成的提示词。
2. `kind=image`：面向位图文生图（主体、构图、光影、材质、氛围、镜头语言等）。
3. `kind=svg`：面向矢量插画/图标（清晰轮廓、扁平或线稿、少杂乱细节、适合 SVG）。
4. 只输出优化后的提示词正文：无标题、无解释、无 markdown 围栏。
5. 输出简洁、完整，不超过 3000 字符。
6. 保留用户核心意图与语言；可补全美学细节，不擅自改题材。

User message 即为 trim 后的原始 prompt（可加一句极短的任务前缀说明 kind，但主体仍是用户原文）。

## Credits

扩展：

- `api/_lib/credits.ts`：`AI_REQUEST_TYPES` + `CREDIT_COSTS.prompt_optimize = 2`
- `src/lib/creditsStore.ts` 联合类型
- `src/components/credits/creditLabels.ts`：展示名如 `Prompt optimize`
- migration：扩展 `ai_request_logs_request_type_check` 增加 `prompt_optimize`

不复用 `text_rewrite`。

## Client UX

### `AiPromptField`

Props（示意）：

```ts
{
  value: string;
  onChange: (value: string) => void;
  kind: 'image' | 'svg';
  disabled?: boolean;
  optimizing: boolean;
  onOptimize: () => void;
  maxLength: number;
  placeholder?: string;
  ariaLabel?: string;
}
```

- textarea `maxLength={3000}`（由调用方传入常量）。
- 右下角绝对定位按钮：黄白背景（浅黄底 + 白/浅边），小 `WandSparkles`。
- 图标按钮必须提供 `aria-label="Optimize prompt"` 和同义 `title`。
- 禁用条件：`disabled`（父级提交中）、`optimizing` 或 `value.trim().length < 3`。
- optimizing 状态由父面板持有；优化期间禁用 textarea、优化按钮和对应的 Generate 按钮，防止旧 prompt 被并发提交。
- 点击时调用 `onOptimize`；成功和失败处理均由父面板负责。

### Panel wiring

- `AiImagePanel` Generation tab：`kind="image"`，`AI_IMAGE_MAX_PROMPT_CHARS = 3000`
- `AiSvgPanel`：`kind="svg"`，`AI_SVG_MAX_PROMPT_CHARS = 3000`
- Edit 表单继续用普通 textarea，不加优化按钮
- 两个面板分别持有 `optimizing` 状态并调用 `optimizeUserPrompt`；成功直接 `setPrompt`，失败写入现有 error 状态
- Generation / SVG 的生成按钮均要求 `prompt.trim().length >= 3`，且在 `optimizing` 时禁用

### Client helper

`src/lib/optimizeUserPrompt.ts`：校验 3–3000 → fetch → `applyCreditsHeader` → 返回 `prompt` 字符串。

## Constants

| 常量 | 值 |
|------|-----|
| `AI_PROMPT_OPTIMIZE_MIN_CHARS` | 3 |
| `AI_PROMPT_OPTIMIZE_MAX_CHARS` | 3000 |
| `AI_PROMPT_OPTIMIZE_MAX_TOKENS` | 2000 |
| `AI_PROMPT_OPTIMIZE_MODEL` | `openai/gpt-5.6-terra` |
| `AI_PROMPT_OPTIMIZE_CREDIT_COST` | 2（体现在 `CREDIT_COSTS`） |
| `AI_IMAGE_MAX_PROMPT_CHARS` | 3000（上调） |
| `AI_SVG_MAX_PROMPT_CHARS` | 3000（上调） |

优化与生成共用 3–3000 字符限制。

## File list

| Action | Path |
|--------|------|
| Add | `supabase/migrations/202608100001_add_prompt_optimize_credit_type.sql` |
| Add | `src/lib/aiPromptOptimize.ts` (+ test) |
| Add | `src/lib/generation/promptOptimize.ts` (+ test) |
| Add | `server/api/assets/optimize-prompt.post.ts` (+ route test if pattern exists) |
| Add | `src/lib/optimizeUserPrompt.ts` (+ test) |
| Add | `src/components/canvas/AiPromptField.tsx` + `.module.css` |
| Update | `api/_lib/credits.ts`, `credits.test.ts` |
| Update | `src/lib/creditsStore.ts`, `src/components/credits/creditLabels.ts` |
| Update | `src/lib/aiImageOptions.ts` / `.test.ts` |
| Update | `src/lib/aiSvgOptions.ts` / `.test.ts` |
| Update | `src/components/canvas/AiImagePanel.tsx`, `AiSvgPanel.tsx` |
| Update | related UI source tests asserting maxLength / button presence |

## Testing

1. Credits：`prompt_optimize` cost = 2；类型出现在白名单。
2. Parse/validate：过短、过长、非法 kind。
3. `promptOptimize`：mock `generateText`，断言 model、`maxOutputTokens: 2000`、system 含 image/svg 分支要求。
4. Route：成功扣费返回 `{ prompt }`；`finishReason: 'length'` 但文本非空仍成功扣费；402；校验失败不扣费。
5. Client helper：header 应用、错误抛出。
6. Constants：image/svg max prompt = 3000。
7. UI 行为：Generation / SVG 使用 `AiPromptField`；优化期间 Generate 禁用；成功替换 prompt；失败保留原文并显示错误；Edit 不含 optimize 按钮。
8. Accessibility：图标按钮有可访问名称和 `title`。

## Out of scope

- Editing tab 优化
- 预览确认 / diff / undo
- 流式输出
- 自动根据 model / ratio / brand colors 注入更多上下文
- 前端直连 Gateway

## Error handling

| 情况 | 行为 |
|------|------|
| 积分不足 | 402，UI 显示现有积分不足文案 |
| 输入 < 3 或 > 3000 | 优化/生成按钮禁用或服务端 400；不发起扣费 |
| Gateway 失败 | 错误信息展示；`withCredits` 退款 |
| 空输出 | 视为失败，不替换输入框 |
| 达到 2000 token 上限且文本非空 | 视为成功，替换输入框并正常扣 2 积分 |
