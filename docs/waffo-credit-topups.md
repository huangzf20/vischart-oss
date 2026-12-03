# VisChart 积分充值

## 套餐与成本口径

| 套餐 | 一次性积分 | 美元税前价 | 每 100 积分 | 估算毛利率 |
| --- | ---: | ---: | ---: | ---: |
| Starter | 1,000 | $8.99 | $0.899 | 29.4% |
| Standard | 2,500 | $20.99 | $0.840 | 28.2% |
| Value | 5,000 | $39.99 | $0.800 | 26.1% |

估算按每积分 $0.0055 的模型成本预算、购买积分全部用完，以及 Waffo 的卡和数字钱包费率 3.9% + $0.50／笔计算，基准订单不含额外销售税。毛利率为（售价 − Waffo 手续费 − 积分数 × $0.0055）÷ 售价。此口径未计退款、免费赠送积分、基础设施或超出预算的模型调用。实际毛利随支付方式、含税金额、功能、分辨率、输入和重试而变化。[Waffo 手续费](https://docs.waffo.ai/mor/fees)

2026-11-10 在 Vercel Gateway Logs 看到一次 Compose 的规划 $0.0129、蓝图 $0.0387、视觉重建 $0.0957 和插图 $0.0800，合计 $0.2273，按 50 积分折合 $0.00455／积分。按新版实测，Flare 832×1040 约 $0.0325，Sunburst 1024×1024 约 $0.0436，Nano Banana 2.1 1024×1024 约 $0.0366。模型调用样本用于成本预算，并非固定单价。[Vercel 请求日志](https://vercel.com/huangzf20s-projects/~/ai-gateway/logs) · [Vercel OpenAI 模型目录](https://vercel.com/ai-gateway/models/labs/openai) · [Nano Banana 2.1](https://vercel.com/changelog/nano-banana-2-1-now-available-on-ai-gateway)


| AI 功能 | 每次扣费 | 按 $0.0055／积分的成本预算 |
| --- | ---: | ---: |
| 文本助手 | 1 | $0.0055 |
| 图表助手 | 5 | $0.0275 |
| 生图 | 40 | $0.2200 |
| 编辑、增强、扩图和重绘 | 40 | $0.2200 |
| 去背景、矢量化和清晰放大 | 5 | $0.0275 |
| 提示词优化 | 2 | $0.0110 |
| SVG 生成 | 55 | $0.3025 |
| Compose | 每页 50 | 每页 $0.2750 |

栅格生成和 SVG 生成的预算覆盖了 Recraft V4.1 Pro 公布的 $0.21／栅格图和 $0.30／矢量图。Arrow 1.1 的 SVG 生成是 $0.20／张。Recraft 原生去背景和矢量化均为 $0.01／次，清晰放大为 $0.004／次。Flare 的 3840×2160 实测为 $0.0858。文本类按输入和输出 token 计费，表内是预算而非每次调用的成本上限。[Recraft V4.1 Pro](https://vercel.com/ai-gateway/models/recraft-v4.1-pro) · [Recraft API 定价](https://www.recraft.ai/docs/api-reference/pricing) · [Arrow 1.1](https://vercel.com/ai-gateway/models/arrow-1.1)

## 测试环境

1. 在与正式数据隔离的 Supabase 测试项目应用 [积分充值迁移](../supabase/migrations/202611100001_add_waffo_credit_topups.sql)。它要求已有 `profiles.credits`。
2. 在连接该测试 Supabase 的 HTTPS 测试部署设置以下服务端变量。商户私钥存为敏感变量。

   | 变量 | 测试环境的值 |
   | --- | --- |
   | `WAFFO_ENVIRONMENT` | `test` |
   | `WAFFO_TEST_SUPABASE_ORIGIN` | 与测试站 Supabase 连接一致的隔离项目 origin |
   | `WAFFO_CHECKOUT_ENABLED` | 配好 webhook 后设为 `true` |
   | `WAFFO_MERCHANT_ID` | `MER_7Y1GpOofQ5sT9guyFUpUuH` |
   | `WAFFO_STORE_ID` | `STO_5COpudpmUXeyINZ1x5R68G` |
   | `WAFFO_PRIVATE_KEY` | Waffo 测试 API 签名私钥 |
   | `WAFFO_PRODUCT_STARTER` | `PROD_6wmdtfqJo7yYVXIkXIxSdW` |
   | `WAFFO_PRODUCT_STANDARD` | `PROD_20nqv6kSUxr3Xyb42Cfx9g` |
   | `WAFFO_PRODUCT_VALUE` | `PROD_35kr0QROgon3me1iPymEWf` |
   | `WAFFO_RETURN_ORIGIN` | 测试站 HTTPS origin，如 `https://preview.example.com` |

3. 在 Waffo 的测试模式添加 HTTP webhook，目标为测试站的 `/api/webhooks/waffo`，订阅 `order.completed` 和 `refund.succeeded`。SDK 内置验签公钥。部署的 webhook 路径需要允许 Waffo 访问。[Waffo Webhook 文档](https://docs.waffo.ai/api-reference/webhooks)
4. 登录测试站，打开右上角 **Pricing**，从站内启动结账。核对成功后余额只增加一次，重复发送相同事件后余额不变。核对部分退款及全额退款。单独打开 Waffo 的商品购买链接不包含 VisChart 账号关联，积分充值入口应使用站内 Pricing。

## 正式环境

2026-11-12 从 Waffo 测试模式发布 Starter、Standard 和 Value 到生产。Waffo 保留三个商品 ID，并在生产环境保存独立的商品版本。VisChart 的公开充值入口是 [站内 Pricing](https://vischart.com/#pricing)，结账会话通过订单引用关联到已登录账号。独立付款链接产生的订单需要人工核对及退款。

生产配置只添加到 Vercel 项目 `vischart` 的 Production 环境。复用正式签名私钥和商户 ID，设置 `WAFFO_ENVIRONMENT=prod`、`WAFFO_STORE_ID=STO_5COpudpmUXeyINZ1x5R68G`、`WAFFO_RETURN_ORIGIN=https://vischart.com`，以及上表三档商品 ID。

上线时应用数据库迁移并部署回调。Waffo 生产 Webhook 指向 `https://vischart.com/api/webhooks/waffo`，使用 Raw 格式，订阅 `order.completed` 和 `refund.succeeded`。用待发布版本验证三档正式结账后，将 `WAFFO_CHECKOUT_ENABLED` 设为 `true` 并发布。需要暂停新订单时，将该值设为 `false` 并重新部署，已创建订单仍可接收付款与退款回调。Waffo 样例事件使用测试签名，真实的生产回调在正式交易后于后台投递记录核对。[Waffo Webhook 测试](https://docs.waffo.ai/api-reference/webhooks#testing)

VisChart 提供 AI 生图，Waffo 上线审核还要求 Prompt Sift、输出审核和可公开访问的内容政策。接入 Prompt Sift 涉及将用户提示词发送给 Waffo，需要和隐私披露及审核流程一起确认。[Waffo AIGC 审核要求](https://docs.waffo.ai/mor/account-reviews/aigc-compliance)
